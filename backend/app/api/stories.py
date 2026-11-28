from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import get_current_user, require_roles
from app.db.session import get_db
from app.models.editorial import EditorialComment, NewsScript, ScriptVersion
from app.models.breaking_news import BreakingNewsPackage
from app.models.news import ConsentRecord, NewsCategory, NewsStory, StoryMedia
from app.models.production import Programme
from app.models.user import User
from app.schemas.news import EditorialCommentCreate, ScriptUpdateRequest, StoryCreateRequest
from app.services.ai_editorial import generate_editorial_package
from app.services.audit_service import record_audit_log
from app.services.notification_service import notify_role, notify_user
from app.services.serializers import serialize_script, serialize_story
from app.services.storage import storage_service

router = APIRouter(prefix="/api/stories", tags=["stories"])


def _next_case_code(db: Session, department: str) -> str:
    count = db.query(NewsStory).count() + 1
    prefix = "CASE" if department == "investigation" else "FNN"
    return f"{prefix}-{count:04d}"


def _get_story_for_access(db: Session, story_id: str, current_user: User) -> NewsStory:
    story = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.programme).joinedload(Programme.assignments),
            joinedload(NewsStory.programme).joinedload(Programme.final_broadcast),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
            joinedload(NewsStory.editorial_comments),
        )
        .filter(NewsStory.id == story_id, NewsStory.is_deleted.is_(False))
        .first()
    )
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")

    roles = set(current_user.role_names)
    if "admin" not in roles and "editor" not in roles and story.author_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to access this story")
    return story


@router.get("")
def list_stories(
    scope: str = "mine",
    department: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.programme).joinedload(Programme.final_broadcast),
        )
        .filter(NewsStory.is_deleted.is_(False))
    )
    roles = set(current_user.role_names)
    if scope != "all" or ("editor" not in roles and "admin" not in roles):
        q = q.filter(NewsStory.author_id == current_user.id)
    if department:
        q = q.filter(NewsStory.department == department)

    stories = q.order_by(NewsStory.created_at.desc()).all()
    return [serialize_story(s, include_timeline=True) for s in stories]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_story(
    payload: StoryCreateRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not (payload.media_permission_confirmed and payload.comedy_fiction_acknowledged and payload.non_defamatory_confirmed):
        raise HTTPException(
            status_code=400,
            detail="You must confirm media permission, fictional comedy disclosure, and non-defamatory guidelines.",
        )

    cat = db.query(NewsCategory).filter(NewsCategory.slug == payload.category_slug, NewsCategory.is_active.is_(True)).first()
    if not cat:
        cat = db.query(NewsCategory).filter(NewsCategory.department_code == payload.department, NewsCategory.is_active.is_(True)).first()
    if not cat:
        raise HTTPException(status_code=400, detail="Invalid news category")

    # STEP 1: USER SUBMITS NEWS -> status = SUBMITTED
    story = NewsStory(
        author_id=current_user.id,
        category_id=cat.id,
        case_code=_next_case_code(db, payload.department),
        title=payload.title.strip() if payload.title else None,
        friend_display_name=payload.friend_display_name.strip(),
        incident_description=payload.incident_description.strip(),
        department=payload.department,
        broadcast_format=payload.broadcast_format,
        incident_date=payload.incident_date,
        location_description=payload.location_description,
        additional_context=payload.additional_context,
        preferred_duration_sec=payload.preferred_duration_sec,
        presenter_preferences=payload.presenter_preferences,
        department_metadata=payload.department_metadata,
        workflow_stage="SUBMITTED",
    )
    db.add(story)
    db.flush()

    consent = ConsentRecord(
        story_id=story.id,
        user_id=current_user.id,
        media_permission_confirmed=payload.media_permission_confirmed,
        comedy_fiction_acknowledged=payload.comedy_fiction_acknowledged,
        non_defamatory_confirmed=payload.non_defamatory_confirmed,
        ip_address=request.client.host if request.client else None,
        confirmed_at=datetime.now(timezone.utc),
    )
    db.add(consent)
    db.flush()

    # STEP 2: AI PREPARES NEWS PACKAGE -> status = READY_FOR_REVIEW
    pkg = await generate_editorial_package(story)
    script = NewsScript(
        story_id=story.id,
        created_by_id=current_user.id,
        status="draft",
        current_version_number=1,
        headline=pkg["headline"],
        secondary_headline=pkg["secondary_headline"],
        category_label=pkg["category_label"],
        story_summary=pkg["story_summary"],
        full_article=pkg.get("full_article", pkg["story_summary"]),
        anchor_1_dialogue=pkg["anchor_1_dialogue"],
        anchor_2_dialogue=pkg["anchor_2_dialogue"],
        reporter_dialogue=pkg["reporter_dialogue"],
        newsroom_discussion=pkg["newsroom_discussion"],
        interview_questions=pkg["interview_questions"],
        panelist_talking_points=pkg["panelist_talking_points"],
        closing_statement=pkg["closing_statement"],
        lower_third_captions=pkg["lower_third_captions"],
        broadcast_graphics_text=pkg.get("broadcast_graphics_text", []),
        breaking_ticker=pkg["breaking_ticker"],
        video_segment_descriptions=pkg["video_segment_descriptions"],
        suggested_programme_sequence=pkg["suggested_programme_sequence"],
        fact_vs_comedy_note=pkg.get("fact_vs_comedy_note", ""),
        ai_provider=pkg.get("ai_provider", "local_editorial_template"),
    )
    db.add(script)
    db.flush()
    db.add(
        ScriptVersion(
            script_id=script.id,
            edited_by_id=current_user.id,
            version_number=1,
            change_summary="AI news package automatically prepared",
            snapshot_json=pkg,
        )
    )
    story.workflow_stage = "READY_FOR_REVIEW"

    if story.department == "breaking_news" or (story.category and story.category.slug == "breaking-news"):
        from app.api.breaking_news import ensure_breaking_package_for_story

        db.flush()
        ensure_breaking_package_for_story(db, story)

    notify_user(
        db,
        user_id=current_user.id,
        event_type="story_received",
        title="News Package Ready for Editor Review",
        message=f"Your submission ({story.case_code}) has been prepared by AI and queued for Senior Editor publishing.",
        link_url=f"/dashboard/stories/{story.id}",
    )
    notify_role(
        db,
        role_name="editor",
        event_type="new_story_submitted",
        title="Story Ready to Approve & Publish",
        message=f"{current_user.full_name} submitted {story.case_code} ({cat.name}). Click Approve & Publish in Control Room.",
        link_url=f"/editor/stories/{story.id}",
    )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="story_submitted",
        entity_type="news_story",
        entity_id=story.id,
        details={"case_code": story.case_code, "department": story.department, "stage": story.workflow_stage},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()

    fresh = _get_story_for_access(db, story.id, current_user)
    return serialize_story(fresh)


@router.get("/{story_id}")
def get_story(story_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    story = _get_story_for_access(db, story_id, current_user)
    data = serialize_story(story)
    roles = set(current_user.role_names)
    is_staff = "editor" in roles or "admin" in roles
    # Users do not see internal editorial notes
    comments = [
        {
            "id": c.id,
            "target_type": c.target_type,
            "body": c.body,
            "is_internal": c.is_internal,
            "created_at": c.created_at,
        }
        for c in story.editorial_comments
        if is_staff or not c.is_internal
    ]
    data["comments"] = comments
    return data


@router.post("/{story_id}/media", status_code=status.HTTP_201_CREATED)
def upload_story_media(
    story_id: str,
    file: UploadFile = File(...),
    caption: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = _get_story_for_access(db, story_id, current_user)
    data, media_type, mime, filename = storage_service.validate_and_read_upload(file, allow_images=True, allow_videos=True)
    storage_key = storage_service.save_bytes(f"story_media/{story.id}", filename, data, content_type=mime)

    media = StoryMedia(
        story_id=story.id,
        uploaded_by_id=current_user.id,
        media_type=media_type,
        original_filename=filename,
        mime_type=mime,
        file_size_bytes=len(data),
        storage_key=storage_key,
        caption=caption,
    )
    db.add(media)
    db.commit()
    db.refresh(media)
    return {
        "id": media.id,
        "media_type": media.media_type,
        "original_filename": media.original_filename,
        "mime_type": media.mime_type,
        "file_size_bytes": media.file_size_bytes,
        "signed_url": storage_service.get_signed_url(media.storage_key),
        "caption": media.caption,
        "created_at": media.created_at,
    }


@router.delete("/{story_id}/media/{media_id}")
def delete_story_media(
    story_id: str,
    media_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = _get_story_for_access(db, story_id, current_user)
    media = db.query(StoryMedia).filter(StoryMedia.id == media_id, StoryMedia.story_id == story.id).first()
    if not media:
        raise HTTPException(status_code=404, detail="Media item not found")
    media.is_deleted = True
    media.deleted_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/{story_id}/generate-script")
async def generate_story_script(
    story_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = _get_story_for_access(db, story_id, current_user)
    pkg = await generate_editorial_package(story)

    existing_count = db.query(NewsScript).filter(NewsScript.story_id == story.id).count()
    script = NewsScript(
        story_id=story.id,
        created_by_id=current_user.id,
        status="draft",
        current_version_number=1,
        headline=pkg["headline"],
        secondary_headline=pkg["secondary_headline"],
        category_label=pkg["category_label"],
        story_summary=pkg["story_summary"],
        full_article=pkg.get("full_article", pkg["story_summary"]),
        anchor_1_dialogue=pkg["anchor_1_dialogue"],
        anchor_2_dialogue=pkg["anchor_2_dialogue"],
        reporter_dialogue=pkg["reporter_dialogue"],
        newsroom_discussion=pkg["newsroom_discussion"],
        interview_questions=pkg["interview_questions"],
        panelist_talking_points=pkg["panelist_talking_points"],
        closing_statement=pkg["closing_statement"],
        lower_third_captions=pkg["lower_third_captions"],
        broadcast_graphics_text=pkg.get("broadcast_graphics_text", []),
        breaking_ticker=pkg["breaking_ticker"],
        video_segment_descriptions=pkg["video_segment_descriptions"],
        suggested_programme_sequence=pkg["suggested_programme_sequence"],
        fact_vs_comedy_note=pkg.get("fact_vs_comedy_note", ""),
        ai_provider=pkg.get("ai_provider", "local_editorial_template"),
    )
    db.add(script)
    db.flush()

    db.add(
        ScriptVersion(
            script_id=script.id,
            edited_by_id=current_user.id,
            version_number=1,
            change_summary=f"Generated script #{existing_count + 1}",
            snapshot_json=pkg,
        )
    )
    if story.workflow_stage != "PUBLISHED":
        story.workflow_stage = "READY_FOR_REVIEW"

    if story.department == "breaking_news" or (story.category and story.category.slug == "breaking-news"):
        from app.api.breaking_news import ensure_breaking_package_for_story

        db.flush()
        ensure_breaking_package_for_story(db, story)

    notify_user(
        db,
        user_id=story.author_id,
        event_type="script_ready",
        title="News Script Ready for Review",
        message=f"A script draft has been generated for {story.case_code}: '{script.headline}'.",
        link_url=f"/dashboard/stories/{story.id}",
    )
    db.commit()
    db.refresh(script)
    return serialize_script(script)


@router.put("/{story_id}/script")
def update_script(
    story_id: str,
    payload: ScriptUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = _get_story_for_access(db, story_id, current_user)
    script = (
        db.query(NewsScript)
        .filter(NewsScript.story_id == story.id)
        .order_by(NewsScript.created_at.desc())
        .first()
    )
    if not script:
        raise HTTPException(status_code=404, detail="No script generated yet")

    roles = set(current_user.role_names)
    if script.status == "approved" and "editor" not in roles and "admin" not in roles:
        raise HTTPException(status_code=400, detail="Approved script can only be modified by an editor")

    data = payload.model_dump(exclude={"change_summary"})
    for field, val in data.items():
        setattr(script, field, val)
    script.current_version_number += 1

    db.add(
        ScriptVersion(
            script_id=script.id,
            edited_by_id=current_user.id,
            version_number=script.current_version_number,
            change_summary=payload.change_summary,
            snapshot_json=data,
        )
    )

    if story.programme:
        for a in story.programme.assignments:
            notify_user(
                db,
                user_id=a.presenter.user_id,
                event_type="script_updated",
                title="Programme Script Updated",
                message=f"Script updated for '{story.programme.title}'. Check your recording studio script.",
                link_url=f"/presenter/studio/{a.id}",
            )

    db.commit()
    db.refresh(script)
    return serialize_script(script)


@router.post("/{story_id}/script/approve")
def approve_script(
    story_id: str,
    current_user: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    story = _get_story_for_access(db, story_id, current_user)
    script = (
        db.query(NewsScript)
        .filter(NewsScript.story_id == story.id)
        .order_by(NewsScript.created_at.desc())
        .first()
    )
    if not script:
        raise HTTPException(status_code=404, detail="No script found to approve")

    script.status = "approved"
    script.approved_by_id = current_user.id
    script.approved_at = datetime.now(timezone.utc)
    if story.workflow_stage != "PUBLISHED":
        story.workflow_stage = "READY_FOR_REVIEW"

    if story.department == "breaking_news" or (story.category and story.category.slug == "breaking-news"):
        from app.api.breaking_news import ensure_breaking_package_for_story

        db.flush()
        ensure_breaking_package_for_story(db, story)

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="script_approved",
        entity_type="news_script",
        entity_id=script.id,
        details={"story_id": story.id},
    )
    db.commit()
    db.refresh(script)
    return serialize_script(script)


@router.post("/{story_id}/approve-and-publish")
async def approve_and_publish_story(
    story_id: str,
    request: Request,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    """Step 3: Senior Newsroom Editor approves & publishes immediately with zero secondary approvals."""
    story = _get_story_for_access(db, story_id, editor)
    script = (
        db.query(NewsScript)
        .filter(NewsScript.story_id == story.id)
        .order_by(NewsScript.created_at.desc())
        .first()
    )
    if not script:
        pkg = await generate_editorial_package(story)
        script = NewsScript(
            story_id=story.id,
            created_by_id=editor.id,
            status="approved",
            current_version_number=1,
            headline=pkg["headline"],
            secondary_headline=pkg["secondary_headline"],
            category_label=pkg["category_label"],
            story_summary=pkg["story_summary"],
            full_article=pkg.get("full_article", pkg["story_summary"]),
            anchor_1_dialogue=pkg["anchor_1_dialogue"],
            anchor_2_dialogue=pkg["anchor_2_dialogue"],
            reporter_dialogue=pkg["reporter_dialogue"],
            newsroom_discussion=pkg["newsroom_discussion"],
            interview_questions=pkg["interview_questions"],
            panelist_talking_points=pkg["panelist_talking_points"],
            closing_statement=pkg["closing_statement"],
            lower_third_captions=pkg["lower_third_captions"],
            broadcast_graphics_text=pkg.get("broadcast_graphics_text", []),
            breaking_ticker=pkg["breaking_ticker"],
            video_segment_descriptions=pkg["video_segment_descriptions"],
            suggested_programme_sequence=pkg["suggested_programme_sequence"],
            fact_vs_comedy_note=pkg.get("fact_vs_comedy_note", ""),
            ai_provider=pkg.get("ai_provider", "local_editorial_template"),
        )
        db.add(script)

    now = datetime.now(timezone.utc)
    script.status = "approved"
    script.approved_by_id = editor.id
    script.approved_at = now

    story.workflow_stage = "PUBLISHED"
    story.assigned_editor_id = editor.id
    story.published_by_id = editor.id
    story.published_at = now
    story.is_featured = True

    if story.department == "breaking_news" or (story.category and story.category.slug == "breaking-news"):
        from app.api.breaking_news import ensure_breaking_package_for_story

        db.flush()
        ensure_breaking_package_for_story(db, story)

    if story.breaking_package and story.breaking_package.assembled_video_storage_key:
        has_voice = story.breaking_package.story_audio_status == "approved" or any(
            s.recording_status == "completed" and s.active_audio_storage_key
            for s in (story.breaking_package.voice_segments or [])
        )
        if has_voice:
            story.breaking_package.story_audio_status = "approved"
            story.breaking_package.production_status = "PUBLISHED"
            story.breaking_package.published_video_at = now

    notify_user(
        db,
        user_id=story.author_id,
        event_type="story_published",
        title="Your FNN 24×7 Report Is Live!",
        message=f"Editor {editor.full_name} approved and published '{script.headline}' ({story.case_code}).",
        link_url=f"/reports/{story.id}",
    )
    record_audit_log(
        db,
        actor_id=editor.id,
        action="story_approved_and_published",
        entity_type="news_story",
        entity_id=story.id,
        details={"case_code": story.case_code, "headline": script.headline},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()

    fresh = _get_story_for_access(db, story.id, editor)
    return serialize_story(fresh)


@router.post("/{story_id}/comments", status_code=status.HTTP_201_CREATED)
def add_editorial_comment(
    story_id: str,
    payload: EditorialCommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    story = _get_story_for_access(db, story_id, current_user)
    roles = set(current_user.role_names)
    is_internal = payload.is_internal and ("editor" in roles or "admin" in roles)
    comment = EditorialComment(
        story_id=story.id,
        author_id=current_user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        body=payload.body,
        is_internal=is_internal,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return {
        "id": comment.id,
        "target_type": comment.target_type,
        "body": comment.body,
        "is_internal": comment.is_internal,
        "created_at": comment.created_at,
    }
