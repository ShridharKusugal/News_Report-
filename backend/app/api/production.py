import re
import threading
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.permissions import require_roles
from app.db.session import SessionLocal, get_db
from app.models.editorial import DiscussionParticipant, DiscussionSession, NewsScript
from app.models.news import NewsStory
from app.models.production import (
    FinalBroadcast,
    PresenterAssignment,
    Programme,
    ProgrammeSegment,
    Recording,
    RecordingReview,
    RenderJob,
)
from app.models.user import PresenterProfile, User
from app.schemas.production import (
    AssignmentCreateRequest,
    DiscussionSessionSetupRequest,
    ProgrammeSegmentsReorderRequest,
    ProgrammeUpdateRequest,
    PublishBroadcastRequest,
    RecordingReviewRequest,
    RenderTriggerRequest,
)
from app.services.audit_service import record_audit_log
from app.services.notification_service import notify_role, notify_user
from app.services.serializers import (
    serialize_assignment,
    serialize_broadcast,
    serialize_programme,
    serialize_render_job,
    serialize_story,
)
from app.services.video_renderer import execute_render_job
from app.services.workflow import check_programme_render_readiness

router = APIRouter(prefix="/api/production", tags=["production"])


def _load_programme(db: Session, programme_id: str) -> Programme:
    prog = (
        db.query(Programme)
        .options(
            joinedload(Programme.story).joinedload(NewsStory.category),
            joinedload(Programme.story).joinedload(NewsStory.media_items),
            joinedload(Programme.story).joinedload(NewsStory.scripts),
            joinedload(Programme.segments).joinedload(ProgrammeSegment.assignment).joinedload(PresenterAssignment.recordings).joinedload(Recording.reviews),
            joinedload(Programme.segments).joinedload(ProgrammeSegment.assignment).joinedload(PresenterAssignment.presenter),
            joinedload(Programme.assignments).joinedload(PresenterAssignment.presenter),
            joinedload(Programme.discussion_session).joinedload(DiscussionSession.participants),
            joinedload(Programme.render_jobs),
            joinedload(Programme.final_broadcast),
        )
        .filter(Programme.id == programme_id, Programme.is_deleted.is_(False))
        .first()
    )
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found")
    return prog


@router.get("/stories")
def list_editor_stories(
    _editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    stories = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.programme).joinedload(Programme.assignments),
        )
        .filter(NewsStory.is_deleted.is_(False))
        .order_by(NewsStory.created_at.desc())
        .all()
    )
    return [serialize_story(s) for s in stories]


@router.post("/stories/{story_id}/programme")
def initialize_or_get_programme(
    story_id: str,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    story = (
        db.query(NewsStory)
        .options(joinedload(NewsStory.category), joinedload(NewsStory.scripts), joinedload(NewsStory.programme))
        .filter(NewsStory.id == story_id, NewsStory.is_deleted.is_(False))
        .first()
    )
    if not story:
        raise HTTPException(status_code=404, detail="Story not found")

    if story.programme:
        return serialize_programme(_load_programme(db, story.programme.id))

    latest_script = (
        db.query(NewsScript)
        .filter(NewsScript.story_id == story.id)
        .order_by(NewsScript.created_at.desc())
        .first()
    )
    if not latest_script:
        raise HTTPException(
            status_code=400,
            detail="Generate the news script before initializing optional video programme production.",
        )
    if latest_script.status != "approved":
        latest_script.status = "approved"
        latest_script.approved_by_id = editor.id
        latest_script.approved_at = datetime.now(timezone.utc)

    prog = Programme(
        story_id=story.id,
        lead_editor_id=editor.id,
        title=latest_script.headline,
        template_code=story.category.default_template if story.category else "standard_bulletin",
        status="planning",
        ticker_text=latest_script.breaking_ticker,
    )
    db.add(prog)
    db.flush()

    seq = latest_script.suggested_programme_sequence or [
        {"segment_type": "channel_opening", "title": "FNN Channel Opening", "duration_sec": 6, "layout_mode": "graphic_card"},
        {"segment_type": "anchor_intro", "title": "Main Anchor Introduction", "duration_sec": 30, "layout_mode": "pip_media"},
        {"segment_type": "field_report", "title": "Field Reporter Coverage", "duration_sec": 30, "layout_mode": "presenter_full"},
        {"segment_type": "anchor_closing", "title": "Final Anchor Conclusion", "duration_sec": 20, "layout_mode": "presenter_full"},
        {"segment_type": "channel_closing", "title": "FNN Channel Closing", "duration_sec": 6, "layout_mode": "graphic_card"},
    ]
    dialogue_map = {
        "anchor_intro": latest_script.anchor_1_dialogue,
        "breaking_report": latest_script.anchor_2_dialogue,
        "field_report": latest_script.reporter_dialogue,
        "discussion_panel": (latest_script.newsroom_discussion or {}).get("moderator_dialogue", ""),
        "anchor_closing": latest_script.closing_statement,
    }

    for idx, item in enumerate(seq, start=1):
        seg_type = item.get("segment_type", "anchor_intro")
        db.add(
            ProgrammeSegment(
                programme_id=prog.id,
                segment_type=seg_type,
                title=item.get("title", f"Segment {idx}"),
                sequence_order=idx,
                duration_sec=int(item.get("duration_sec", 25)),
                layout_mode=item.get("layout_mode", "presenter_full"),
                lower_third_title=latest_script.headline[:120],
                lower_third_subtitle=latest_script.category_label,
                script_excerpt=dialogue_map.get(seg_type, ""),
                is_mandatory=seg_type not in ("channel_opening", "channel_closing", "media_insert"),
            )
        )

    story.assigned_editor_id = editor.id
    if story.workflow_stage not in ("PUBLISHED", "published"):
        story.workflow_stage = "READY_FOR_REVIEW"
    db.commit()
    return serialize_programme(_load_programme(db, prog.id))


@router.get("/programmes/{programme_id}")
def get_programme(
    programme_id: str,
    _editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    return serialize_programme(_load_programme(db, programme_id))


@router.patch("/programmes/{programme_id}")
def update_programme(
    programme_id: str,
    payload: ProgrammeUpdateRequest,
    _editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    prog = db.query(Programme).filter(Programme.id == programme_id, Programme.is_deleted.is_(False)).first()
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(prog, k, v)
    db.commit()
    return serialize_programme(_load_programme(db, programme_id))


@router.put("/programmes/{programme_id}/segments")
def update_programme_segments(
    programme_id: str,
    payload: ProgrammeSegmentsReorderRequest,
    _editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    prog = _load_programme(db, programme_id)
    existing_map = {s.id: s for s in prog.segments}

    for seg_in in payload.segments:
        if seg_in.id and seg_in.id in existing_map:
            seg = existing_map[seg_in.id]
            seg.segment_type = seg_in.segment_type
            seg.title = seg_in.title
            seg.sequence_order = seg_in.sequence_order
            seg.duration_sec = seg_in.duration_sec
            seg.layout_mode = seg_in.layout_mode
            seg.lower_third_title = seg_in.lower_third_title
            seg.lower_third_subtitle = seg_in.lower_third_subtitle
            seg.script_excerpt = seg_in.script_excerpt
            seg.media_asset_id = seg_in.media_asset_id
            seg.is_mandatory = seg_in.is_mandatory
            seg.is_omitted = seg_in.is_omitted
            seg.omission_reason = seg_in.omission_reason
        else:
            db.add(
                ProgrammeSegment(
                    programme_id=prog.id,
                    segment_type=seg_in.segment_type,
                    title=seg_in.title,
                    sequence_order=seg_in.sequence_order,
                    duration_sec=seg_in.duration_sec,
                    layout_mode=seg_in.layout_mode,
                    lower_third_title=seg_in.lower_third_title,
                    lower_third_subtitle=seg_in.lower_third_subtitle,
                    script_excerpt=seg_in.script_excerpt,
                    media_asset_id=seg_in.media_asset_id,
                    is_mandatory=seg_in.is_mandatory,
                    is_omitted=seg_in.is_omitted,
                    omission_reason=seg_in.omission_reason,
                )
            )
    db.commit()
    return serialize_programme(_load_programme(db, programme_id))


@router.post("/programmes/{programme_id}/assignments", status_code=status.HTTP_201_CREATED)
def assign_presenter_to_segment(
    programme_id: str,
    payload: AssignmentCreateRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    prog = _load_programme(db, programme_id)
    seg = db.query(ProgrammeSegment).filter(ProgrammeSegment.id == payload.segment_id, ProgrammeSegment.programme_id == prog.id).first()
    if not seg:
        raise HTTPException(status_code=404, detail="Segment not found in programme")

    presenter = db.query(PresenterProfile).filter(PresenterProfile.id == payload.presenter_id, PresenterProfile.is_deleted.is_(False)).first()
    if not presenter:
        raise HTTPException(status_code=404, detail="Presenter not found")
    if presenter.approval_status != "approved":
        raise HTTPException(status_code=400, detail="Presenter must be approved before receiving assignments")
    if not presenter.is_available:
        raise HTTPException(status_code=400, detail="Cannot assign an unavailable presenter")

    existing = db.query(PresenterAssignment).filter(PresenterAssignment.segment_id == seg.id).first()
    if existing:
        if existing.is_locked:
            raise HTTPException(status_code=400, detail="Segment assignment is locked after approval")
        existing.presenter_id = presenter.id
        existing.role_name = payload.role_name
        existing.script_text = payload.script_text
        existing.recording_instructions = payload.recording_instructions
        existing.expected_duration_sec = payload.expected_duration_sec
        existing.deadline_at = payload.deadline_at
        existing.status = "assigned"
        assignment = existing
    else:
        assignment = PresenterAssignment(
            programme_id=prog.id,
            segment_id=seg.id,
            presenter_id=presenter.id,
            assigned_by_id=editor.id,
            role_name=payload.role_name,
            script_text=payload.script_text,
            recording_instructions=payload.recording_instructions,
            expected_duration_sec=payload.expected_duration_sec,
            deadline_at=payload.deadline_at,
            status="assigned",
        )
        db.add(assignment)
        db.flush()

    prog.status = "recording"
    if prog.story:
        notify_user(
            db,
            user_id=prog.story.author_id,
            event_type="production_started",
            title="Human Presenters Assigned",
            message=f"Presenters have been assigned to record '{prog.title}'.",
            link_url=f"/dashboard/stories/{prog.story_id}",
        )

    notify_user(
        db,
        user_id=presenter.user_id,
        event_type="new_assignment",
        title="New Recording Assignment",
        message=f"You are assigned as {payload.role_name} for '{prog.title}' ({seg.title}).",
        link_url=f"/presenter/studio/{assignment.id}",
    )
    record_audit_log(
        db,
        actor_id=editor.id,
        action="presenter_assigned",
        entity_type="presenter_assignment",
        entity_id=assignment.id,
        details={"presenter_id": presenter.id, "segment": seg.title},
    )
    db.commit()
    return serialize_programme(_load_programme(db, prog.id))


@router.put("/programmes/{programme_id}/discussion")
def setup_discussion_session(
    programme_id: str,
    payload: DiscussionSessionSetupRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    prog = _load_programme(db, programme_id)
    session = db.query(DiscussionSession).filter(DiscussionSession.programme_id == prog.id).first()
    if not session:
        session = DiscussionSession(
            programme_id=prog.id,
            topic=payload.topic,
            recording_mode=payload.recording_mode,
            moderator_instructions=payload.moderator_instructions,
        )
        db.add(session)
        db.flush()
    else:
        session.topic = payload.topic
        session.recording_mode = payload.recording_mode
        session.moderator_instructions = payload.moderator_instructions
        db.query(DiscussionParticipant).filter(DiscussionParticipant.session_id == session.id).delete()

    for p_in in payload.participants:
        presenter = db.query(PresenterProfile).filter(PresenterProfile.id == p_in.presenter_id).first()
        if not presenter or not presenter.is_available or presenter.approval_status != "approved":
            raise HTTPException(status_code=400, detail=f"Presenter {p_in.presenter_id} is unavailable or unapproved")

        # Create/link dedicated discussion segment if individual mode
        seg = ProgrammeSegment(
            programme_id=prog.id,
            segment_type="discussion_panel",
            title=f"Panel: {p_in.panel_role} ({presenter.display_name})",
            sequence_order=len(prog.segments) + p_in.speaking_order,
            duration_sec=25,
            layout_mode="split_panel",
            lower_third_title=payload.topic[:120],
            lower_third_subtitle=f"{p_in.panel_role} • {presenter.display_name}",
            script_excerpt=p_in.dialogue_prompt,
            is_mandatory=(payload.recording_mode == "individual"),
        )
        db.add(seg)
        db.flush()

        assign = PresenterAssignment(
            programme_id=prog.id,
            segment_id=seg.id,
            presenter_id=presenter.id,
            assigned_by_id=editor.id,
            role_name=p_in.panel_role,
            script_text=p_in.dialogue_prompt,
            recording_instructions=p_in.recording_instructions or f"Panel mode: {payload.recording_mode}.",
            expected_duration_sec=25,
            status="assigned",
        )
        db.add(assign)
        db.flush()

        db.add(
            DiscussionParticipant(
                session_id=session.id,
                presenter_id=presenter.id,
                assignment_id=assign.id,
                panel_role=p_in.panel_role,
                speaking_order=p_in.speaking_order,
                dialogue_prompt=p_in.dialogue_prompt,
                questions_to_answer=p_in.questions_to_answer,
                recording_instructions=p_in.recording_instructions,
            )
        )
        notify_user(
            db,
            user_id=presenter.user_id,
            event_type="panel_assignment",
            title="Newsroom Panel Assignment",
            message=f"Assigned as {p_in.panel_role} on topic: '{payload.topic}'.",
            link_url=f"/presenter/studio/{assign.id}",
        )

    db.commit()
    return serialize_programme(_load_programme(db, prog.id))


@router.post("/recordings/{recording_id}/review")
def review_recording(
    recording_id: str,
    payload: RecordingReviewRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(Recording)
        .options(
            joinedload(Recording.assignment).joinedload(PresenterAssignment.programme).joinedload(Programme.story),
            joinedload(Recording.presenter),
        )
        .filter(Recording.id == recording_id, Recording.is_deleted.is_(False))
        .first()
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Recording not found")

    assignment = rec.assignment
    review = RecordingReview(
        recording_id=rec.id,
        reviewer_id=editor.id,
        decision=payload.decision,
        notes=payload.notes,
    )
    db.add(review)

    if payload.decision == "approved":
        rec.status = "approved"
        rec.is_selected_for_broadcast = True
        rec.is_locked = True
        assignment.status = "approved"
        assignment.is_locked = True
        notify_user(
            db,
            user_id=rec.presenter.user_id,
            event_type="recording_approved",
            title="Recording Approved",
            message=f"Your take v{rec.version_number} for '{assignment.programme.title}' was approved and locked.",
            link_url=f"/presenter/studio/{assignment.id}",
        )
    elif payload.decision == "revision_requested":
        rec.status = "revision_requested"
        rec.is_locked = False
        assignment.status = "revision_requested"
        assignment.is_locked = False
        notify_user(
            db,
            user_id=rec.presenter.user_id,
            event_type="retake_requested",
            title="Retake Requested by Editor",
            message=f"Retake requested for '{assignment.programme.title}': {payload.notes or 'See studio notes.'}",
            link_url=f"/presenter/studio/{assignment.id}",
        )
    elif payload.decision == "rejected":
        rec.status = "rejected"
        rec.is_selected_for_broadcast = False
        assignment.status = "rejected"
    elif payload.decision == "reopened":
        rec.status = "under_review"
        rec.is_locked = False
        assignment.status = "under_review"
        assignment.is_locked = False

    db.flush()

    if assignment.programme:
        prog = _load_programme(db, assignment.programme_id)
        readiness = check_programme_render_readiness(prog)
        if readiness.ready and prog.story:
            notify_role(
                db,
                role_name="editor",
                event_type="all_recordings_approved",
                title="All Required Recordings Approved",
                message=f"'{prog.title}' is ready for FFmpeg broadcast assembly.",
                link_url=f"/editor/programmes/{prog.id}",
            )

    record_audit_log(
        db,
        actor_id=editor.id,
        action=f"recording_{payload.decision}",
        entity_type="recording",
        entity_id=rec.id,
        details={"notes": payload.notes},
    )
    db.commit()
    return {"ok": True, "recording_status": rec.status, "assignment_status": assignment.status}


@router.post("/programmes/{programme_id}/render", status_code=status.HTTP_202_ACCEPTED)
def trigger_render(
    programme_id: str,
    payload: RenderTriggerRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    prog = _load_programme(db, programme_id)
    readiness = check_programme_render_readiness(prog)
    if not readiness.ready:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Cannot start rendering until all mandatory non-omitted segments have approved recordings.",
                "missing_segments": readiness.missing_segments,
                "pending_segments": readiness.pending_segments,
            },
        )

    job = RenderJob(
        programme_id=prog.id,
        triggered_by_id=editor.id,
        render_profile=payload.render_profile,
        status="queued",
        progress_percent=0,
        current_step="Queued for FFmpeg assembly",
    )
    db.add(job)
    prog.status = "rendering"
    db.flush()

    record_audit_log(
        db,
        actor_id=editor.id,
        action="render_triggered",
        entity_type="render_job",
        entity_id=job.id,
        details={"programme_id": prog.id, "profile": payload.render_profile},
    )
    db.commit()
    db.refresh(job)

    settings = get_settings()
    if settings.USE_CELERY_WORKER:
        from app.workers.render_tasks import render_programme_task
        task = render_programme_task.delay(job.id)
        job.celery_task_id = task.id
        db.commit()
    else:
        t = threading.Thread(target=execute_render_job, args=(job.id,), daemon=True)
        t.start()

    return serialize_render_job(job)


@router.get("/render-jobs/{job_id}")
def get_render_job(
    job_id: str,
    _editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    job = db.query(RenderJob).filter(RenderJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Render job not found")
    return serialize_render_job(job)


@router.post("/programmes/{programme_id}/publish")
def publish_programme(
    programme_id: str,
    payload: PublishBroadcastRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    prog = _load_programme(db, programme_id)
    latest_completed = next(
        (j for j in prog.render_jobs if j.status == "completed" and j.output_storage_key),
        None,
    )
    if not latest_completed:
        raise HTTPException(
            status_code=400,
            detail="Cannot publish before a video rendering job has completed successfully.",
        )

    now = datetime.now(timezone.utc)
    prog.is_broadcast_approved = True
    prog.approved_at = now
    prog.status = "published"
    if prog.story:
        prog.story.workflow_stage = "PUBLISHED"
        if not prog.story.published_by_id:
            prog.story.published_by_id = editor.id
        if not prog.story.published_at:
            prog.story.published_at = now
        prog.story.is_featured = payload.is_featured

    credits = []
    seen = set()
    for a in prog.assignments:
        if a.presenter and a.segment and not a.segment.is_omitted:
            label = f"{a.presenter.display_name} ({a.role_name})"
            if label not in seen:
                seen.add(label)
                credits.append(label)

    base_slug = re.sub(r"[^a-z0-9]+", "-", (payload.headline or prog.title).lower()).strip("-")[:60]
    slug = f"{prog.story.case_code.lower()}-{base_slug}" if prog.story else base_slug

    fb = prog.final_broadcast
    if not fb:
        fb = FinalBroadcast(
            programme_id=prog.id,
            render_job_id=latest_completed.id,
            published_by_id=editor.id,
            slug=slug,
            headline=payload.headline or prog.title,
            description=payload.description or (prog.story.incident_description if prog.story else prog.title),
            category_slug=prog.story.category.slug if prog.story and prog.story.category else "breaking-news",
            category_name=prog.story.category.name if prog.story and prog.story.category else "Breaking News",
            video_storage_key=latest_completed.output_storage_key,
            thumbnail_storage_key=latest_completed.thumbnail_storage_key,
            duration_sec=latest_completed.output_duration_sec or 0.0,
            presenter_credits=credits,
            allow_download=payload.allow_download,
            is_published=True,
            published_at=now,
        )
        db.add(fb)
    else:
        fb.render_job_id = latest_completed.id
        fb.headline = payload.headline or prog.title
        fb.description = payload.description or fb.description
        fb.video_storage_key = latest_completed.output_storage_key
        fb.thumbnail_storage_key = latest_completed.thumbnail_storage_key
        fb.duration_sec = latest_completed.output_duration_sec or fb.duration_sec
        fb.presenter_credits = credits
        fb.allow_download = payload.allow_download
        fb.is_published = True
        fb.published_at = now

    if prog.story:
        notify_user(
            db,
            user_id=prog.story.author_id,
            event_type="broadcast_published",
            title="Final FNN Broadcast Published!",
            message=f"'{fb.headline}' is now live on FNN 24×7.",
            link_url=f"/broadcasts/{fb.slug}",
        )

    record_audit_log(
        db,
        actor_id=editor.id,
        action="broadcast_published",
        entity_type="final_broadcast",
        entity_id=fb.id,
        details={"slug": fb.slug},
    )
    db.commit()
    db.refresh(fb)
    return serialize_broadcast(fb)
