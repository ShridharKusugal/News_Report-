from datetime import datetime, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import require_roles
from app.db.session import get_db
from app.models.editorial import DiscussionParticipant, DiscussionSession, NewsScript, ScriptVersion
from app.models.individual_news import IndividualNews, Student
from app.models.news import ConsentRecord, NewsCategory, NewsStory
from app.models.production import (
    PresenterAssignment,
    Programme,
    ProgrammeSegment,
)
from app.models.user import PresenterProfile, User
from app.schemas.individual_news import IndividualNewsAssignRequest, IndividualNewsUpdateRequest
from app.services.audit_service import record_audit_log
from app.services.individual_news_generator import (
    DEPARTMENTS,
    DEPARTMENT_TO_CORE_CODE,
    STUDENT_DIRECTORY_NAMES,
    regenerate_single_student_package,
)
from app.services.notification_service import notify_user

router = APIRouter(prefix="/api/individual-news", tags=["individual-news"])


def _compute_production_status(item: IndividualNews, db: Session) -> tuple[str, str | None, str | None, list[dict[str, Any]]]:
    if not item.linked_story_id:
        return item.production_status, None, None, []

    prog = (
        db.query(Programme)
        .options(
            joinedload(Programme.segments).joinedload(ProgrammeSegment.assignment).joinedload(PresenterAssignment.presenter),
            joinedload(Programme.final_broadcast),
        )
        .filter(Programme.story_id == item.linked_story_id, Programme.is_deleted.is_(False))
        .first()
    )
    if not prog:
        return item.production_status, None, None, []

    assignments_summary = []
    for seg in sorted(prog.segments, key=lambda s: s.sequence_order):
        if seg.assignment:
            a = seg.assignment
            assignments_summary.append(
                {
                    "assignment_id": a.id,
                    "segment_id": seg.id,
                    "segment_type": seg.segment_type,
                    "segment_title": seg.title,
                    "presenter_id": a.presenter_id,
                    "presenter_name": a.presenter.display_name if a.presenter else "",
                    "role_name": a.role_name,
                    "status": a.status,
                    "is_locked": a.is_locked,
                }
            )

    slug = prog.final_broadcast.slug if prog.final_broadcast and prog.final_broadcast.is_published else None
    return prog.status, prog.id, slug, assignments_summary


def _serialize_individual(item: IndividualNews, db: Session, include_assignments: bool = False) -> dict[str, Any]:
    prod_status, prog_id, pub_slug, assignments = (
        _compute_production_status(item, db)
        if include_assignments or item.linked_story_id
        else (item.production_status, None, None, [])
    )
    if item.production_status != prod_status:
        item.production_status = prod_status

    return {
        "id": item.id,
        "news_code": item.news_code,
        "student_id": item.student_id,
        "student_name": item.student.display_name if item.student else "",
        "linked_story_id": item.linked_story_id,
        "linked_programme_id": prog_id,
        "published_broadcast_slug": pub_slug,
        "headline": item.headline,
        "secondary_headline": item.secondary_headline,
        "department": item.department,
        "programme_format": item.programme_format,
        "incident_description": item.incident_description,
        "article": item.article,
        "anchor_1_script": item.anchor_1_script,
        "anchor_2_script": item.anchor_2_script,
        "reporter_script": item.reporter_script,
        "discussion_script": item.discussion_script or {},
        "discussion_questions": item.discussion_questions or [],
        "ticker_text": item.ticker_text,
        "final_verdict": item.final_verdict,
        "approval_status": item.approval_status,
        "production_status": prod_status,
        "generation_variant": item.generation_variant,
        "assignments_summary": assignments if include_assignments else [],
        "created_at": item.created_at,
        "updated_at": item.updated_at,
    }


def _ensure_linked_programme(item: IndividualNews, actor: User, db: Session) -> Programme:
    if item.linked_story_id:
        existing_prog = db.query(Programme).filter(Programme.story_id == item.linked_story_id, Programme.is_deleted.is_(False)).first()
        if existing_prog:
            return existing_prog

    core_dept, core_slug, default_fmt = DEPARTMENT_TO_CORE_CODE.get(
        item.department, ("breaking_news", "breaking-news", "urgent_bulletin")
    )
    cat = db.query(NewsCategory).filter(NewsCategory.slug == core_slug).first()
    if not cat:
        cat = db.query(NewsCategory).first()

    now = datetime.now(timezone.utc)
    story = NewsStory(
        author_id=actor.id,
        category_id=cat.id,
        assigned_editor_id=actor.id,
        case_code=item.news_code,
        title=item.headline[:200],
        friend_display_name=item.student.display_name,
        incident_description=item.incident_description,
        department=core_dept,
        broadcast_format=default_fmt,
        location_description="FNN 24×7 Studio & Campus Desk",
        preferred_duration_sec=150,
        workflow_stage="programme_planning",
        is_fiction_labeled=True,
    )
    db.add(story)
    db.flush()

    db.add(
        ConsentRecord(
            story_id=story.id,
            user_id=actor.id,
            media_permission_confirmed=True,
            comedy_fiction_acknowledged=True,
            non_defamatory_confirmed=True,
            confirmed_at=now,
        )
    )

    script_payload = {
        "headline": item.headline[:220],
        "secondary_headline": item.secondary_headline[:260],
        "category_label": item.department,
        "story_summary": item.incident_description,
        "anchor_1_dialogue": item.anchor_1_script,
        "anchor_2_dialogue": item.anchor_2_script,
        "reporter_dialogue": item.reporter_script,
        "newsroom_discussion": item.discussion_script,
        "interview_questions": item.discussion_questions,
        "panelist_talking_points": item.discussion_questions,
        "closing_statement": item.final_verdict,
        "lower_third_captions": [
            {"title": item.headline[:70], "subtitle": f"{item.department.upper()} | FICTIONAL COMEDY"},
            {"title": item.student.display_name.upper(), "subtitle": item.news_code},
        ],
        "breaking_ticker": item.ticker_text[:300],
        "video_segment_descriptions": [
            "Channel Opening Slate",
            "Main Anchor Introduction",
            "Co-Anchor Commentary",
            "Field Reporter Coverage",
            "Newsroom Discussion Panel",
            "Final Humorous Verdict & Sign-off",
        ],
        "suggested_programme_sequence": [
            {"segment_type": "channel_opening", "title": "FNN 24×7 Channel Opening", "duration_sec": 6, "layout_mode": "graphic_card"},
            {"segment_type": "anchor_intro", "title": "Main Anchor Introduction", "duration_sec": 25, "layout_mode": "presenter_full"},
            {"segment_type": "breaking_report", "title": "Co-Anchor Desk Follow-up", "duration_sec": 25, "layout_mode": "presenter_full"},
            {"segment_type": "field_report", "title": "Field Reporter Coverage", "duration_sec": 25, "layout_mode": "presenter_full"},
            {"segment_type": "discussion_panel", "title": "Newsroom Discussion Panel", "duration_sec": 35, "layout_mode": "split_panel"},
            {"segment_type": "anchor_closing", "title": "Final Verdict & Closing", "duration_sec": 20, "layout_mode": "presenter_full"},
            {"segment_type": "channel_closing", "title": "FNN 24×7 Channel Closing", "duration_sec": 6, "layout_mode": "graphic_card"},
        ],
        "fact_vs_comedy_note": "Purely fictional harmless comedy spotlight generated for Individual Friendship News.",
    }
    script = NewsScript(
        story_id=story.id,
        created_by_id=actor.id,
        approved_by_id=actor.id,
        ai_provider="individual_friendship_engine",
        status="approved",
        approved_at=now,
        **script_payload,
    )
    db.add(script)
    db.flush()
    db.add(
        ScriptVersion(
            script_id=script.id,
            edited_by_id=actor.id,
            version_number=1,
            change_summary=f"Initialized from {item.news_code}",
            snapshot_json=script_payload,
        )
    )

    prog = Programme(
        story_id=story.id,
        lead_editor_id=actor.id,
        title=item.headline[:220],
        template_code=cat.default_template if cat else "standard_bulletin",
        status="planning",
        ticker_text=item.ticker_text[:300],
    )
    db.add(prog)
    db.flush()

    dialogue_map = {
        "anchor_intro": item.anchor_1_script,
        "breaking_report": item.anchor_2_script,
        "field_report": item.reporter_script,
        "discussion_panel": (item.discussion_script or {}).get("moderator_dialogue", ""),
        "anchor_closing": item.final_verdict,
    }
    for idx, seg_def in enumerate(script_payload["suggested_programme_sequence"], start=1):
        st = seg_def["segment_type"]
        db.add(
            ProgrammeSegment(
                programme_id=prog.id,
                segment_type=st,
                title=seg_def["title"],
                sequence_order=idx,
                duration_sec=seg_def["duration_sec"],
                layout_mode=seg_def["layout_mode"],
                lower_third_title=item.student.display_name,
                lower_third_subtitle=f"{item.department} • {item.news_code}",
                script_excerpt=dialogue_map.get(st, ""),
                is_mandatory=st not in ("channel_opening", "channel_closing", "media_insert"),
            )
        )

    item.linked_story_id = story.id
    item.approval_status = "approved"
    item.production_status = "planning"
    db.commit()
    return prog


@router.get("")
def list_individual_news(
    q: str = Query(default="", max_length=120),
    department: str = Query(default="all"),
    production_status: str = Query(default="all"),
    sort: str = Query(default="alphabetical_asc"),
    db: Session = Depends(get_db),
):
    query = db.query(IndividualNews).options(joinedload(IndividualNews.student)).join(Student)

    if q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            (Student.display_name.ilike(pattern))
            | (IndividualNews.headline.ilike(pattern))
            | (IndividualNews.news_code.ilike(pattern))
        )

    if department != "all":
        query = query.filter(IndividualNews.department == department)

    if production_status != "all":
        query = query.filter(IndividualNews.production_status == production_status)

    if sort == "alphabetical_desc":
        query = query.order_by(Student.display_name.desc())
    elif sort == "latest":
        query = query.order_by(IndividualNews.updated_at.desc(), IndividualNews.news_code.desc())
    elif sort == "code":
        query = query.order_by(IndividualNews.news_code.asc())
    else:
        query = query.order_by(Student.display_name.asc())

    items = query.all()
    total_students = db.query(Student).count()
    return {
        "total_students": total_students,
        "filtered_count": len(items),
        "departments": DEPARTMENTS,
        "items": [_serialize_individual(it, db, include_assignments=False) for it in items],
    }


@router.get("/{news_id}")
def get_individual_news(news_id: str, db: Session = Depends(get_db)):
    item = (
        db.query(IndividualNews)
        .options(joinedload(IndividualNews.student))
        .filter((IndividualNews.id == news_id) | (IndividualNews.news_code == news_id))
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Individual news record not found")
    data = _serialize_individual(item, db, include_assignments=True)
    db.commit()
    return data


@router.put("/{news_id}")
def update_individual_news(
    news_id: str,
    payload: IndividualNewsUpdateRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    item = (
        db.query(IndividualNews)
        .options(joinedload(IndividualNews.student))
        .filter(IndividualNews.id == news_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Individual news record not found")

    # Ensure headline remains unique across other student records
    clash = (
        db.query(IndividualNews)
        .filter(IndividualNews.headline == payload.headline, IndividualNews.id != item.id)
        .first()
    )
    if clash:
        raise HTTPException(status_code=400, detail="Headline must be unique across all individual student reports")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, val)

    # Sync changes to linked NewsScript if already connected to production
    if item.linked_story_id:
        script = db.query(NewsScript).filter(NewsScript.story_id == item.linked_story_id).order_by(NewsScript.created_at.desc()).first()
        if script:
            script.headline = item.headline[:220]
            script.secondary_headline = item.secondary_headline[:260]
            script.anchor_1_dialogue = item.anchor_1_script
            script.anchor_2_dialogue = item.anchor_2_script
            script.reporter_dialogue = item.reporter_script
            script.newsroom_discussion = item.discussion_script
            script.closing_statement = item.final_verdict
            script.breaking_ticker = item.ticker_text[:300]
            script.current_version_number += 1

    record_audit_log(
        db,
        actor_id=editor.id,
        action="individual_news_edited",
        entity_type="individual_news",
        entity_id=item.id,
        details={"news_code": item.news_code},
    )
    db.commit()
    db.refresh(item)
    return _serialize_individual(item, db, include_assignments=True)


@router.post("/{news_id}/regenerate")
async def regenerate_individual_news(
    news_id: str,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    item = (
        db.query(IndividualNews)
        .options(joinedload(IndividualNews.student))
        .filter(IndividualNews.id == news_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Individual news record not found")

    try:
        idx = STUDENT_DIRECTORY_NAMES.index(item.student.display_name)
    except ValueError:
        idx = int(item.news_code.split("-")[-1]) - 1

    next_variant = item.generation_variant + 1
    pkg = await regenerate_single_student_package(idx, item.student.display_name, next_variant)

    # Ensure unique headline even after regeneration
    while (
        db.query(IndividualNews)
        .filter(IndividualNews.headline == pkg["headline"], IndividualNews.id != item.id)
        .first()
    ):
        pkg["headline"] = f"{pkg['headline']} ({item.news_code})"

    item.headline = pkg["headline"][:240]
    item.secondary_headline = pkg["secondary_headline"][:280]
    item.department = pkg["department"]
    item.programme_format = pkg["programme_format"]
    item.incident_description = pkg["incident_description"]
    item.article = pkg["article"]
    item.anchor_1_script = pkg["anchor_1_script"]
    item.anchor_2_script = pkg["anchor_2_script"]
    item.reporter_script = pkg["reporter_script"]
    item.discussion_script = pkg["discussion_script"]
    item.discussion_questions = pkg["discussion_questions"]
    item.ticker_text = pkg["ticker_text"][:320]
    item.final_verdict = pkg["final_verdict"]
    item.generation_variant = next_variant

    record_audit_log(
        db,
        actor_id=editor.id,
        action="individual_news_regenerated",
        entity_type="individual_news",
        entity_id=item.id,
        details={"news_code": item.news_code, "variant": next_variant},
    )
    db.commit()
    db.refresh(item)
    return _serialize_individual(item, db, include_assignments=True)


@router.post("/{news_id}/start-broadcast")
def start_individual_broadcast(
    news_id: str,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    item = (
        db.query(IndividualNews)
        .options(joinedload(IndividualNews.student))
        .filter(IndividualNews.id == news_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Individual news record not found")

    prog = _ensure_linked_programme(item, editor, db)
    return {
        "programme_id": prog.id,
        "story_id": prog.story_id,
        "news": _serialize_individual(item, db, include_assignments=True),
    }


@router.post("/{news_id}/assign-presenters")
def assign_presenters_to_individual_news(
    news_id: str,
    payload: IndividualNewsAssignRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    item = (
        db.query(IndividualNews)
        .options(joinedload(IndividualNews.student))
        .filter(IndividualNews.id == news_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Individual news record not found")

    prog = _ensure_linked_programme(item, editor, db)
    prog = (
        db.query(Programme)
        .options(joinedload(Programme.segments), joinedload(Programme.story))
        .filter(Programme.id == prog.id)
        .first()
    )

    seg_by_type = {s.segment_type: s for s in prog.segments}

    def _assign(seg_type: str, presenter_id: str | None, role_name: str, script_text: str):
        if not presenter_id or seg_type not in seg_by_type:
            return
        seg = seg_by_type[seg_type]
        p = db.query(PresenterProfile).filter(PresenterProfile.id == presenter_id, PresenterProfile.is_deleted.is_(False)).first()
        if not p or p.approval_status != "approved" or not p.is_available:
            raise HTTPException(status_code=400, detail=f"Presenter {presenter_id} is unavailable or unapproved")

        existing = db.query(PresenterAssignment).filter(PresenterAssignment.segment_id == seg.id).first()
        if existing:
            if existing.is_locked:
                return
            existing.presenter_id = p.id
            existing.role_name = role_name
            existing.script_text = script_text
            existing.status = "assigned"
            assign = existing
        else:
            assign = PresenterAssignment(
                programme_id=prog.id,
                segment_id=seg.id,
                presenter_id=p.id,
                assigned_by_id=editor.id,
                role_name=role_name,
                script_text=script_text,
                recording_instructions=f"Individual broadcast spotlight for {item.student.display_name} ({item.news_code}). Record in 16:9.",
                expected_duration_sec=seg.duration_sec,
                status="assigned",
            )
            db.add(assign)
            db.flush()

        notify_user(
            db,
            user_id=p.user_id,
            event_type="new_assignment",
            title=f"New Studio Assignment ({item.news_code})",
            message=f"Assigned as {role_name} for {item.student.display_name}: '{item.headline}'.",
            link_url=f"/presenter/studio/{assign.id}",
        )

    _assign("anchor_intro", payload.anchor_1_presenter_id, "Main News Anchor", item.anchor_1_script)
    _assign("breaking_report", payload.anchor_2_presenter_id, "Co-Anchor", item.anchor_2_script)
    _assign("field_report", payload.reporter_presenter_id, "Field Reporter", item.reporter_script)
    _assign("anchor_closing", payload.anchor_1_presenter_id, "Main News Anchor", item.final_verdict)

    disc_data = item.discussion_script or {}
    if payload.moderator_presenter_id or payload.panelist_1_presenter_id or payload.panelist_2_presenter_id:
        session = db.query(DiscussionSession).filter(DiscussionSession.programme_id == prog.id).first()
        if not session:
            session = DiscussionSession(
                programme_id=prog.id,
                topic=disc_data.get("topic", item.headline),
                recording_mode="individual",
                moderator_instructions="Individual speaker-ordered panel recordings.",
            )
            db.add(session)
            db.flush()
        else:
            db.query(DiscussionParticipant).filter(DiscussionParticipant.session_id == session.id).delete()

        # Assign Moderator to primary discussion_panel segment if present
        if payload.moderator_presenter_id:
            _assign(
                "discussion_panel",
                payload.moderator_presenter_id,
                "Debate Moderator",
                disc_data.get("moderator_dialogue", item.headline),
            )
            db.add(
                DiscussionParticipant(
                    session_id=session.id,
                    presenter_id=payload.moderator_presenter_id,
                    panel_role="Moderator",
                    speaking_order=1,
                    dialogue_prompt=disc_data.get("moderator_dialogue", ""),
                    questions_to_answer=item.discussion_questions or [],
                )
            )

        for idx, (pid, role_lbl, key) in enumerate(
            [
                (payload.panelist_1_presenter_id, "Panelist 1", "panelist_1_dialogue"),
                (payload.panelist_2_presenter_id, "Panelist 2", "panelist_2_dialogue"),
            ],
            start=2,
        ):
            if pid:
                p = db.query(PresenterProfile).filter(PresenterProfile.id == pid, PresenterProfile.is_available.is_(True)).first()
                if not p:
                    raise HTTPException(status_code=400, detail=f"Panelist {pid} unavailable")
                seg = ProgrammeSegment(
                    programme_id=prog.id,
                    segment_type="discussion_panel",
                    title=f"Panel: {role_lbl} ({p.display_name})",
                    sequence_order=len(prog.segments) + idx,
                    duration_sec=20,
                    layout_mode="split_panel",
                    lower_third_title=item.student.display_name,
                    lower_third_subtitle=f"{role_lbl} • {item.news_code}",
                    script_excerpt=disc_data.get(key, ""),
                    is_mandatory=True,
                )
                db.add(seg)
                db.flush()
                pa = PresenterAssignment(
                    programme_id=prog.id,
                    segment_id=seg.id,
                    presenter_id=p.id,
                    assigned_by_id=editor.id,
                    role_name=role_lbl,
                    script_text=disc_data.get(key, ""),
                    recording_instructions="Individual speaker-ordered panel take.",
                    expected_duration_sec=20,
                    status="assigned",
                )
                db.add(pa)
                db.flush()
                db.add(
                    DiscussionParticipant(
                        session_id=session.id,
                        presenter_id=p.id,
                        assignment_id=pa.id,
                        panel_role=role_lbl,
                        speaking_order=idx,
                        dialogue_prompt=disc_data.get(key, ""),
                        questions_to_answer=[],
                    )
                )

    prog.status = "recording"
    if prog.story:
        prog.story.workflow_stage = "recording_assignments_issued"
    item.production_status = "recording"
    db.commit()
    return _serialize_individual(item, db, include_assignments=True)
