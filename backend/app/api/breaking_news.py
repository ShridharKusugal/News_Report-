from datetime import datetime, timezone
from pathlib import Path
import tempfile
import threading
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload, sessionmaker

from app.core.config import get_settings
from app.core.permissions import get_current_user, require_roles
from app.db.session import get_db
from app.models.breaking_news import (
    AnchorVoiceLibraryItem,
    BreakingNewsAudioTrack,
    BreakingNewsPackage,
    BreakingNewsVoiceSegment,
)
from app.models.editorial import NewsScript, ScriptVersion
from app.models.news import ConsentRecord, NewsCategory, NewsStory
from app.models.user import User
from app.services.audit_service import record_audit_log
from app.services.breaking_ai import build_five_voice_segments, build_local_breaking_package, generate_breaking_news_package, VOICE_ROLE_OPTIONS
from app.services.breaking_renderer import execute_breaking_video_render
from app.services.notification_service import notify_role, notify_user
from app.services.serializers import serialize_story
from app.services.storage import storage_service
from app.services.studio_sfx import generate_studio_instrumental_wav, PRESET_META

router = APIRouter(prefix="/api/breaking-news", tags=["breaking-news"])


class BreakingSubmitRequest(BaseModel):
    friend_display_name: str = Field(min_length=1, max_length=120)
    title: str | None = Field(default=None, max_length=200)
    incident_description: str = Field(min_length=15, max_length=5000)
    category_slug: str = "breaking-news"
    incident_date: str | None = None
    location_description: str | None = None
    preferred_language: str = Field(default="kn-en", pattern="^(kn|en|hi|kn-en)$")
    urgency_level: str = Field(default="urgent", pattern="^(flash|urgent|high|standard)$")
    additional_context: str | None = None
    media_permission_confirmed: bool
    comedy_fiction_acknowledged: bool
    non_defamatory_confirmed: bool


class StudioMetadataUpdate(BaseModel):
    presenter_name: str | None = None
    reporter_name: str | None = None
    headline: str | None = None
    breaking_ticker: str | None = None
    lower_third_override: str | None = None
    target_resolution: str | None = None
    target_fps: int | None = Field(default=None, ge=24, le=60)


class SegmentUpdateRequest(BaseModel):
    voice_role: str | None = None
    presenter_name: str | None = None
    presenter_id: str | None = None
    active_language: str | None = Field(default=None, pattern="^(kn|en|hi|kn-en)$")
    script_kn: str | None = None
    script_en: str | None = None
    script_hi: str | None = None
    script_mixed: str | None = None
    expected_duration_sec: float | None = Field(default=None, ge=1.0, le=300.0)
    trim_start_sec: float | None = Field(default=None, ge=0.0, le=300.0)
    trim_end_sec: float | None = Field(default=None, ge=0.2, le=600.0)
    volume_gain: float | None = Field(default=None, ge=0.3, le=2.0)
    sync_offset_sec: float | None = Field(default=None, ge=0.0, le=300.0)


class AudioTrackUpdateRequest(BaseModel):
    title: str | None = None
    volume: float | None = Field(default=None, ge=0.01, le=0.35)
    start_time_sec: float | None = Field(default=None, ge=0.0, le=600.0)
    end_time_sec: float | None = Field(default=None, ge=0.1, le=600.0)
    fade_in_sec: float | None = Field(default=None, ge=0.0, le=10.0)
    fade_out_sec: float | None = Field(default=None, ge=0.0, le=10.0)
    is_enabled: bool | None = None


class AssembleRequest(BaseModel):
    target_resolution: str | None = None
    target_fps: int | None = None


class VoiceLibraryApprovalRequest(BaseModel):
    approval_status: str = Field(pattern="^(approved|pending|rejected)$")


class StoryAudioReviewRequest(BaseModel):
    decision: str = Field(pattern="^(approved|revision_requested|rejected)$")
    notes: str = ""
    auto_assemble: bool = False


class AttachLibraryAudioRequest(BaseModel):
    intro_library_audio_id: str | None = None
    closing_library_audio_id: str | None = None


def _probe_audio_duration(data: bytes, filename: str) -> float | None:
    try:
        import sys
        ve_root = Path(__file__).resolve().parents[3] / "video-engine"
        if str(ve_root) not in sys.path:
            sys.path.insert(0, str(ve_root))
        from rendering.breaking_news_assembler import _probe_duration
        from rendering.ffmpeg_pipeline import find_ffmpeg_executable

        ffmpeg = find_ffmpeg_executable(get_settings().FFMPEG_PATH)
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / (Path(filename).name or "audio.webm")
            p.write_bytes(data)
            return round(_probe_duration(ffmpeg, p), 2)
    except Exception:
        return None


def _serialize_voice_item(v: AnchorVoiceLibraryItem) -> dict[str, Any]:
    return {
        "id": v.id,
        "title": v.title,
        "language": v.language,
        "category": v.category,
        "anchor_name": v.anchor_name,
        "original_filename": v.original_filename,
        "mime_type": v.mime_type,
        "duration_sec": v.duration_sec,
        "approval_status": v.approval_status,
        "signed_audio_url": storage_service.get_signed_url(v.storage_key),
        "created_at": v.created_at,
    }


def _effective_segment_duration(seg: BreakingNewsVoiceSegment) -> float:
    if seg.raw_duration_sec:
        start = max(0.0, float(seg.trim_start_sec or 0.0))
        end = float(seg.trim_end_sec) if (seg.trim_end_sec and seg.trim_end_sec > start) else float(seg.raw_duration_sec)
        return round(max(0.5, end - start), 2)
    return round(float(seg.expected_duration_sec or 6.0), 2)


def _serialize_voice_segment(seg: BreakingNewsVoiceSegment) -> dict[str, Any]:
    return {
        "id": seg.id,
        "breaking_package_id": seg.breaking_package_id,
        "story_id": seg.story_id,
        "segment_key": seg.segment_key,
        "slot_order": seg.slot_order,
        "title": seg.title,
        "time_window_label": seg.time_window_label,
        "expected_duration_sec": seg.expected_duration_sec,
        "effective_duration_sec": _effective_segment_duration(seg),
        "voice_role": seg.voice_role,
        "presenter_id": seg.presenter_id,
        "presenter_name": seg.presenter_name,
        "script_kn": seg.script_kn,
        "script_en": seg.script_en,
        "script_hi": seg.script_hi,
        "script_mixed": seg.script_mixed,
        "active_language": seg.active_language,
        "source_mode": seg.source_mode,
        "audio_url": storage_service.get_signed_url(seg.active_audio_storage_key) if seg.active_audio_storage_key else None,
        "audio_filename": seg.active_audio_filename,
        "audio_mime_type": seg.active_audio_mime_type,
        "file_size_bytes": seg.file_size_bytes,
        "raw_duration_sec": seg.raw_duration_sec,
        "trim_start_sec": seg.trim_start_sec,
        "trim_end_sec": seg.trim_end_sec,
        "volume_gain": seg.volume_gain,
        "sync_offset_sec": seg.sync_offset_sec,
        "footage_url": storage_service.get_signed_url(seg.footage_storage_key) if seg.footage_storage_key else None,
        "footage_filename": seg.footage_filename,
        "footage_media_type": seg.footage_media_type,
        "recording_status": seg.recording_status,
        "updated_at": seg.updated_at,
    }


def _serialize_audio_track(tr: BreakingNewsAudioTrack) -> dict[str, Any]:
    return {
        "id": tr.id,
        "track_type": tr.track_type,
        "title": tr.title,
        "source_kind": tr.source_kind,
        "audio_url": storage_service.get_signed_url(tr.storage_key),
        "original_filename": tr.original_filename,
        "mime_type": tr.mime_type,
        "file_size_bytes": tr.file_size_bytes,
        "duration_sec": tr.duration_sec,
        "volume": tr.volume,
        "start_time_sec": tr.start_time_sec,
        "end_time_sec": tr.end_time_sec,
        "fade_in_sec": tr.fade_in_sec,
        "fade_out_sec": tr.fade_out_sec,
        "is_enabled": tr.is_enabled,
    }


def ensure_voice_segments(db: Session, story: NewsStory, pkg: BreakingNewsPackage) -> bool:
    """Create any missing voice slots without ever modifying/overwriting already stored segments."""
    existing_keys = {s.segment_key for s in (pkg.voice_segments or [])}
    defaults = build_five_voice_segments(
        story,
        preferred_language=pkg.preferred_language,
        urgency_level=pkg.urgency_level,
    )
    created_any = False
    for d in defaults:
        if d["segment_key"] in existing_keys:
            continue
        seg = BreakingNewsVoiceSegment(
            breaking_package_id=pkg.id,
            story_id=story.id,
            segment_key=d["segment_key"],
            slot_order=d["slot_order"],
            title=d["title"],
            time_window_label=d["time_window_label"],
            expected_duration_sec=d["expected_duration_sec"],
            voice_role=d["voice_role"],
            presenter_name=d["presenter_name"],
            active_language=d["active_language"],
            script_kn=d["script_kn"],
            script_en=d["script_en"],
            script_hi=d["script_hi"],
            script_mixed=d["script_mixed"],
            source_mode="pending",
            recording_status="pending",
        )
        db.add(seg)
        pkg.voice_segments.append(seg)
        created_any = True
    if created_any:
        db.flush()
    return created_any


def compute_production_breakdown(story: NewsStory | None, pkg: BreakingNewsPackage) -> dict[str, Any]:
    segments = sorted(pkg.voice_segments or [], key=lambda x: x.slot_order)
    completed_slots = [s for s in segments if s.recording_status == "completed" and s.active_audio_storage_key]
    has_legacy_approved = bool(pkg.story_audio_storage_key and pkg.story_audio_status == "approved")
    has_any_human_voice = bool(completed_slots or has_legacy_approved)

    media_active = [m for m in (story.media_items if story else []) if not m.is_deleted]
    slot_footage = [s for s in segments if s.footage_storage_key]
    has_footage = bool(media_active or slot_footage)

    voice_status = (
        "VOICE_RECORDING_COMPLETED"
        if (len(segments) >= 5 and len(completed_slots) == len(segments)) or has_legacy_approved
        else ("VOICE_RECORDING_IN_PROGRESS" if (completed_slots or pkg.story_audio_storage_key) else "VOICE_RECORDING_PENDING")
    )
    footage_status = "FOOTAGE_UPLOADED" if has_footage else "FOOTAGE_PENDING"

    if pkg.production_status not in ("VIDEO_RENDERING", "VIDEO_READY_FOR_REVIEW", "PUBLISHED"):
        if voice_status == "VOICE_RECORDING_COMPLETED" and has_footage:
            pkg.production_status = "READY_FOR_ASSEMBLY"
        elif voice_status == "VOICE_RECORDING_COMPLETED":
            pkg.production_status = "VOICE_RECORDING_COMPLETED"
        elif voice_status == "VOICE_RECORDING_IN_PROGRESS":
            pkg.production_status = "VOICE_RECORDING_IN_PROGRESS"
        else:
            pkg.production_status = "VOICE_RECORDING_PENDING"

    segment_statuses = []
    missing_requirements: list[str] = []
    timeline_cursor = 2.8  # opening card
    for s in segments:
        done = bool(s.recording_status == "completed" and s.active_audio_storage_key)
        eff_dur = _effective_segment_duration(s)
        short_name = s.title.split("–")[-1].strip() if "–" in s.title else s.title
        status_label = "Recording Completed" if done else "Recording Pending"
        segment_statuses.append({
            "segment_key": s.segment_key,
            "slot_order": s.slot_order,
            "label": short_name,
            "title": s.title,
            "status_text": status_label,
            "completed": done,
            "start_sec": round(timeline_cursor, 2),
            "duration_sec": eff_dur,
        })
        timeline_cursor += eff_dur
        if not done:
            missing_requirements.append(f"Waiting for {short_name} Recording")

    if not has_footage:
        missing_requirements.append("Waiting for Incident Photos or Video Footage")

    total_timeline_sec = round(timeline_cursor + 2.8, 2)  # + closing slate

    return {
        "script_status": "SCRIPT_READY",
        "voice_status": voice_status,
        "footage_status": footage_status,
        "has_any_human_voice": has_any_human_voice,
        "completed_voice_slots": len(completed_slots),
        "total_voice_slots": len(segments),
        "segment_statuses": segment_statuses,
        "missing_requirements": missing_requirements,
        "total_timeline_duration_sec": total_timeline_sec,
        "available_roles": VOICE_ROLE_OPTIONS,
    }


def _serialize_breaking_package(pkg: BreakingNewsPackage | None, story: NewsStory | None = None) -> dict[str, Any] | None:
    if not pkg:
        return None
    breakdown = compute_production_breakdown(story, pkg)
    segments = sorted(pkg.voice_segments or [], key=lambda x: x.slot_order)
    tracks = list(pkg.audio_tracks or [])

    return {
        "id": pkg.id,
        "story_id": pkg.story_id,
        "preferred_language": pkg.preferred_language,
        "urgency_level": pkg.urgency_level,
        "production_status": pkg.production_status,
        "video_title": pkg.video_title,
        "short_intro": pkg.short_intro,
        "female_anchor_script": pkg.female_anchor_script,
        "supporting_narration_segments": pkg.supporting_narration_segments or [],
        "closing_announcement": pkg.closing_announcement,
        "suggested_media_sequence": pkg.suggested_media_sequence or [],
        "suggested_duration_sec": pkg.suggested_duration_sec,
        "anchor_name": pkg.anchor_name,
        "presenter_name": pkg.presenter_name,
        "reporter_name": pkg.reporter_name,
        "lower_third_override": pkg.lower_third_override,
        "target_resolution": pkg.target_resolution,
        "target_fps": pkg.target_fps,
        "intro_library_audio_id": pkg.intro_library_audio_id,
        "closing_library_audio_id": pkg.closing_library_audio_id,
        "story_audio_url": storage_service.get_signed_url(pkg.story_audio_storage_key) if pkg.story_audio_storage_key else None,
        "story_audio_filename": pkg.story_audio_filename,
        "story_audio_duration_sec": pkg.story_audio_duration_sec,
        "story_audio_status": pkg.story_audio_status,
        "story_audio_notes": pkg.story_audio_notes,
        "has_genuine_human_audio": breakdown["has_any_human_voice"],
        "voice_segments": [_serialize_voice_segment(s) for s in segments],
        "audio_tracks": [_serialize_audio_track(t) for t in tracks],
        "production_breakdown": breakdown,
        "assembled_video_url": storage_service.get_signed_url(pkg.assembled_video_storage_key) if pkg.assembled_video_storage_key else None,
        "assembled_video_download_url": storage_service.get_signed_url(pkg.assembled_video_storage_key, download=True) if pkg.assembled_video_storage_key else None,
        "assembled_thumbnail_url": storage_service.get_signed_url(pkg.assembled_thumbnail_storage_key) if pkg.assembled_thumbnail_storage_key else None,
        "assembled_duration_sec": pkg.assembled_duration_sec,
        "assembled_resolution": pkg.assembled_resolution,
        "render_progress_percent": pkg.render_progress_percent,
        "render_current_step": pkg.render_current_step,
        "render_error_message": pkg.render_error_message,
        "render_log": pkg.render_log or [],
        "published_video_at": pkg.published_video_at,
    }


def _load_breaking_story(db: Session, story_id: str) -> NewsStory:
    st = (
        db.query(NewsStory)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.audio_tracks),
        )
        .filter(NewsStory.id == story_id, NewsStory.is_deleted.is_(False))
        .first()
    )
    if not st:
        raise HTTPException(status_code=404, detail="Breaking news story not found")
    return st


def _authorize_story_studio(st: NewsStory, current_user: User) -> None:
    roles = set(current_user.role_names)
    if not ({"admin", "editor", "presenter"}.intersection(roles) or st.author_id == current_user.id):
        raise HTTPException(status_code=403, detail="Not authorized to edit this Breaking News studio")


# ---------------------------------------------------------------------------
# PUBLIC BREAKING NEWS VIDEO FEED (Approved & Completed Videos Only)
# ---------------------------------------------------------------------------

@router.get("/public")
def list_public_breaking_videos(db: Session = Depends(get_db)):
    """Return published breaking news videos sorted newest first. Never returns drafts or pending audio."""
    stories = (
        db.query(NewsStory)
        .join(BreakingNewsPackage, BreakingNewsPackage.story_id == NewsStory.id)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.published_by),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.audio_tracks),
        )
        .filter(
            NewsStory.is_deleted.is_(False),
            NewsStory.workflow_stage.in_(["PUBLISHED", "published"]),
            BreakingNewsPackage.assembled_video_storage_key.isnot(None),
            BreakingNewsPackage.story_audio_status == "approved",
        )
        .order_by(BreakingNewsPackage.published_video_at.desc(), NewsStory.published_at.desc())
        .all()
    )
    return [
        {
            **serialize_story(st, include_timeline=False),
            "breaking_package": _serialize_breaking_package(st.breaking_package, st),
        }
        for st in stories
    ]


@router.get("/public/{story_id}")
def get_public_breaking_video(story_id: str, db: Session = Depends(get_db)):
    st = _load_breaking_story(db, story_id)
    pkg = st.breaking_package
    if (
        st.workflow_stage not in ("PUBLISHED", "published")
        or not pkg
        or not pkg.assembled_video_storage_key
        or pkg.story_audio_status != "approved"
    ):
        raise HTTPException(status_code=404, detail="Published breaking news video not found")

    st.view_count = (st.view_count or 0) + 1
    db.commit()

    related = (
        db.query(NewsStory)
        .join(BreakingNewsPackage, BreakingNewsPackage.story_id == NewsStory.id)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.audio_tracks),
        )
        .filter(
            NewsStory.id != st.id,
            NewsStory.is_deleted.is_(False),
            NewsStory.workflow_stage.in_(["PUBLISHED", "published"]),
            BreakingNewsPackage.assembled_video_storage_key.isnot(None),
            BreakingNewsPackage.story_audio_status == "approved",
        )
        .order_by(BreakingNewsPackage.published_video_at.desc(), NewsStory.published_at.desc())
        .limit(6)
        .all()
    )
    return {
        "story": {
            **serialize_story(st, include_timeline=False),
            "breaking_package": _serialize_breaking_package(pkg, st),
        },
        "related": [
            {
                **serialize_story(r, include_timeline=False),
                "breaking_package": _serialize_breaking_package(r.breaking_package, r),
            }
            for r in related
        ],
    }


# ---------------------------------------------------------------------------
# BREAKING NEWS SUBMISSION, STUDIO LIST & PACKAGE INITIALIZATION
# ---------------------------------------------------------------------------

def ensure_breaking_package_for_story(db: Session, story: NewsStory) -> BreakingNewsPackage:
    """Idempotently initialize BreakingNewsPackage & 5 voice slots for any story (e.g. legacy FNN-0008)."""
    if story.breaking_package:
        ensure_voice_segments(db, story, story.breaking_package)
        return story.breaking_package

    pkg_data = build_local_breaking_package(story, preferred_language="kn-en", urgency_level="urgent")
    latest_sc = sorted(story.scripts, key=lambda x: x.created_at, reverse=True)[0] if story.scripts else None
    pkg = BreakingNewsPackage(
        story_id=story.id,
        preferred_language="kn-en",
        urgency_level="urgent",
        production_status="VOICE_RECORDING_PENDING",
        video_title=(latest_sc.headline if latest_sc else pkg_data["video_title"])[:220],
        short_intro=latest_sc.story_summary if latest_sc else pkg_data["short_intro"],
        female_anchor_script=latest_sc.anchor_1_dialogue if latest_sc else pkg_data["female_anchor_script"],
        supporting_narration_segments=pkg_data["supporting_narration_segments"],
        closing_announcement=latest_sc.closing_statement if latest_sc else pkg_data["closing_announcement"],
        suggested_media_sequence=pkg_data["suggested_media_sequence"],
        suggested_duration_sec=pkg_data["suggested_duration_sec"],
        render_current_step="VOICE RECORDING PENDING – Please record or upload genuine human narration.",
    )
    db.add(pkg)
    db.flush()
    story.breaking_package = pkg
    ensure_voice_segments(db, story, pkg)
    return pkg


@router.get("/studio/stories")
def list_breaking_studio_stories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    roles = set(current_user.role_names)
    q = (
        db.query(NewsStory)
        .outerjoin(BreakingNewsPackage, BreakingNewsPackage.story_id == NewsStory.id)
        .options(
            joinedload(NewsStory.category),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.audio_tracks),
        )
        .filter(
            NewsStory.is_deleted.is_(False),
            or_(BreakingNewsPackage.id.isnot(None), NewsStory.department == "breaking_news"),
        )
    )
    if not {"admin", "editor", "presenter"}.intersection(roles):
        q = q.filter(NewsStory.author_id == current_user.id)
    rows = q.order_by(NewsStory.created_at.desc()).all()
    changed = False
    for st in rows:
        if not st.breaking_package:
            ensure_breaking_package_for_story(db, st)
            changed = True
    if changed:
        db.commit()
    return [
        {
            **serialize_story(st, include_timeline=False),
            "breaking_package": _serialize_breaking_package(st.breaking_package, st),
        }
        for st in rows
    ]
    return [
        {
            **serialize_story(st, include_timeline=False),
            "breaking_package": _serialize_breaking_package(st.breaking_package, st),
        }
        for st in rows
    ]


@router.post("/submit", status_code=status.HTTP_201_CREATED)
async def submit_breaking_news(
    payload: BreakingSubmitRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not (payload.media_permission_confirmed and payload.comedy_fiction_acknowledged and payload.non_defamatory_confirmed):
        raise HTTPException(status_code=400, detail="Permission, comedy fiction, and non-defamatory confirmations are required.")

    cat = db.query(NewsCategory).filter(NewsCategory.slug == payload.category_slug, NewsCategory.is_active.is_(True)).first()
    if not cat:
        cat = db.query(NewsCategory).filter(NewsCategory.slug == "breaking-news").first()

    count = db.query(NewsStory).count() + 1
    story = NewsStory(
        author_id=current_user.id,
        category_id=cat.id,
        case_code=f"BRK-{count:04d}",
        title=payload.title.strip() if payload.title else None,
        friend_display_name=payload.friend_display_name.strip(),
        incident_description=payload.incident_description.strip(),
        department=cat.department_code if cat else "breaking_news",
        broadcast_format="breaking_news_video",
        incident_date=payload.incident_date,
        location_description=payload.location_description,
        additional_context=payload.additional_context,
        preferred_duration_sec=60,
        workflow_stage="SUBMITTED",
    )
    db.add(story)
    db.flush()

    db.add(
        ConsentRecord(
            story_id=story.id,
            user_id=current_user.id,
            media_permission_confirmed=True,
            comedy_fiction_acknowledged=True,
            non_defamatory_confirmed=True,
            ip_address=request.client.host if request.client else None,
            confirmed_at=datetime.now(timezone.utc),
        )
    )
    db.flush()

    pkg_data = await generate_breaking_news_package(
        story,
        preferred_language=payload.preferred_language,
        urgency_level=payload.urgency_level,
    )

    script = NewsScript(
        story_id=story.id,
        created_by_id=current_user.id,
        status="draft",
        current_version_number=1,
        headline=pkg_data["headline"],
        secondary_headline=pkg_data["secondary_headline"],
        category_label=cat.name if cat else "Breaking News",
        story_summary=pkg_data["short_intro"],
        full_article=pkg_data["full_article"],
        anchor_1_dialogue=pkg_data["female_anchor_script"],
        anchor_2_dialogue=pkg_data["anchor_2_dialogue"],
        reporter_dialogue=pkg_data["reporter_dialogue"],
        newsroom_discussion=pkg_data["newsroom_discussion"],
        interview_questions=pkg_data["interview_questions"],
        panelist_talking_points=pkg_data["panelist_talking_points"],
        closing_statement=pkg_data["closing_announcement"],
        lower_third_captions=pkg_data["lower_third_captions"],
        broadcast_graphics_text=pkg_data["broadcast_graphics_text"],
        breaking_ticker=pkg_data["breaking_ticker"],
        video_segment_descriptions=pkg_data["video_segment_descriptions"],
        suggested_programme_sequence=pkg_data["suggested_programme_sequence"],
        fact_vs_comedy_note=pkg_data["fact_vs_comedy_note"],
        ai_provider=pkg_data["ai_provider"],
    )
    db.add(script)
    db.flush()
    db.add(
        ScriptVersion(
            script_id=script.id,
            edited_by_id=current_user.id,
            version_number=1,
            change_summary="AI Breaking News package prepared",
            snapshot_json=pkg_data,
        )
    )

    breaking_pkg = BreakingNewsPackage(
        story_id=story.id,
        preferred_language=payload.preferred_language,
        urgency_level=payload.urgency_level,
        production_status="VOICE_RECORDING_PENDING",
        video_title=pkg_data["video_title"],
        short_intro=pkg_data["short_intro"],
        female_anchor_script=pkg_data["female_anchor_script"],
        supporting_narration_segments=pkg_data["supporting_narration_segments"],
        closing_announcement=pkg_data["closing_announcement"],
        suggested_media_sequence=pkg_data["suggested_media_sequence"],
        suggested_duration_sec=pkg_data["suggested_duration_sec"],
        render_current_step="VOICE RECORDING PENDING – Please record or upload genuine human narration.",
    )
    db.add(breaking_pkg)
    db.flush()

    ensure_voice_segments(db, story, breaking_pkg)
    story.workflow_stage = "READY_FOR_REVIEW"

    notify_role(
        db,
        role_name="presenter",
        event_type="anchor_audio_needed",
        title="Breaking News Voices Needed",
        message=f"Breaking News {story.case_code} is ready in the Production Studio for genuine human voice recording.",
        link_url=f"/breaking-news/studio/{story.id}",
    )
    notify_role(
        db,
        role_name="editor",
        event_type="new_breaking_story",
        title="Breaking News Studio Opened",
        message=f"{story.case_code} submitted. Open Production Studio to prepare voices, BGM, and 1080p MP4.",
        link_url=f"/breaking-news/studio/{story.id}",
    )
    db.commit()

    fresh = _load_breaking_story(db, story.id)
    return {
        **serialize_story(fresh),
        "breaking_package": _serialize_breaking_package(fresh.breaking_package, fresh),
    }


@router.get("/stories/{story_id}")
def get_breaking_story_detail(
    story_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)

    had_pkg = bool(st.breaking_package)
    pkg = ensure_breaking_package_for_story(db, st)
    if not had_pkg or ensure_voice_segments(db, st, pkg):
        db.commit()
        st = _load_breaking_story(db, story_id)

    return {
        **serialize_story(st),
        "breaking_package": _serialize_breaking_package(st.breaking_package, st),
    }


@router.patch("/stories/{story_id}/metadata")
def update_studio_metadata(
    story_id: str,
    payload: StudioMetadataUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    pkg = st.breaking_package
    if not pkg:
        raise HTTPException(status_code=404, detail="Breaking news package not found")

    if payload.presenter_name is not None:
        pkg.presenter_name = payload.presenter_name.strip() or pkg.presenter_name
        pkg.anchor_name = pkg.presenter_name
    if payload.reporter_name is not None:
        pkg.reporter_name = payload.reporter_name.strip() or pkg.reporter_name
    if payload.lower_third_override is not None:
        pkg.lower_third_override = payload.lower_third_override.strip() or None
    if payload.target_resolution in {"1920x1080", "1280x720"}:
        pkg.target_resolution = payload.target_resolution
    if payload.target_fps is not None:
        pkg.target_fps = payload.target_fps

    if st.scripts:
        latest = sorted(st.scripts, key=lambda x: x.created_at, reverse=True)[0]
        if payload.headline is not None:
            latest.headline = payload.headline.strip() or latest.headline
            pkg.video_title = latest.headline[:220]
        if payload.breaking_ticker is not None:
            latest.breaking_ticker = payload.breaking_ticker.strip() or latest.breaking_ticker

    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.post("/stories/{story_id}/refresh-package")
async def refresh_breaking_media_sequence(
    story_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    if not st.breaking_package:
        raise HTTPException(status_code=404, detail="Breaking news package not found")

    pkg_data = await generate_breaking_news_package(
        st,
        preferred_language=st.breaking_package.preferred_language,
        urgency_level=st.breaking_package.urgency_level,
    )
    st.breaking_package.suggested_media_sequence = pkg_data["suggested_media_sequence"]
    st.breaking_package.suggested_duration_sec = pkg_data["suggested_duration_sec"]
    ensure_voice_segments(db, st, st.breaking_package)
    db.commit()
    return _serialize_breaking_package(st.breaking_package, st)


# ---------------------------------------------------------------------------
# 5 INDEPENDENT VOICE SLOTS (SCRIPT SYNC, MIC RECORDING, AUDIO UPLOAD, TRIM, FOOTAGE)
# ---------------------------------------------------------------------------

def _get_or_init_segment(db: Session, st: NewsStory, segment_key: str) -> BreakingNewsVoiceSegment:
    if not st.breaking_package:
        raise HTTPException(status_code=404, detail="Breaking news package not found")
    ensure_voice_segments(db, st, st.breaking_package)
    seg = next((s for s in st.breaking_package.voice_segments if s.segment_key == segment_key), None)
    if not seg:
        raise HTTPException(status_code=404, detail=f"Voice segment '{segment_key}' not found")
    return seg


@router.put("/stories/{story_id}/segments/{segment_key}")
def update_voice_segment(
    story_id: str,
    segment_key: str,
    payload: SegmentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    seg = _get_or_init_segment(db, st, segment_key)

    if payload.voice_role is not None:
        seg.voice_role = payload.voice_role.strip()
    if payload.presenter_name is not None:
        seg.presenter_name = payload.presenter_name.strip() or seg.presenter_name
        if segment_key == "anchor_intro" and st.breaking_package:
            st.breaking_package.presenter_name = seg.presenter_name
            st.breaking_package.anchor_name = seg.presenter_name
        elif segment_key == "field_reporter" and st.breaking_package:
            st.breaking_package.reporter_name = seg.presenter_name
    if payload.presenter_id is not None:
        seg.presenter_id = payload.presenter_id or None
    if payload.active_language is not None:
        seg.active_language = payload.active_language
    if payload.script_kn is not None:
        seg.script_kn = payload.script_kn
    if payload.script_en is not None:
        seg.script_en = payload.script_en
    if payload.script_hi is not None:
        seg.script_hi = payload.script_hi
    if payload.script_mixed is not None:
        seg.script_mixed = payload.script_mixed
    if payload.expected_duration_sec is not None:
        seg.expected_duration_sec = payload.expected_duration_sec
    if payload.trim_start_sec is not None:
        seg.trim_start_sec = payload.trim_start_sec
    if payload.trim_end_sec is not None:
        seg.trim_end_sec = payload.trim_end_sec
    if payload.volume_gain is not None:
        seg.volume_gain = payload.volume_gain
    if payload.sync_offset_sec is not None:
        seg.sync_offset_sec = payload.sync_offset_sec
    seg.updated_by_id = current_user.id

    if st.breaking_package:
        compute_production_breakdown(st, st.breaking_package)
    db.commit()
    db.refresh(seg)
    return _serialize_voice_segment(seg)


@router.post("/stories/{story_id}/segments/{segment_key}/audio", status_code=status.HTTP_201_CREATED)
def upload_segment_voice_audio(
    story_id: str,
    segment_key: str,
    request: Request,
    file: UploadFile = File(...),
    source_mode: str = Form("mic_recording"),
    voice_role: str | None = Form(None),
    presenter_name: str | None = Form(None),
    trim_start_sec: float = Form(0.0),
    trim_end_sec: float | None = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    seg = _get_or_init_segment(db, st, segment_key)

    data, mime, filename = storage_service.validate_and_read_audio_upload(file)
    dur = _probe_audio_duration(data, filename)
    key = storage_service.save_bytes(f"breaking_segments/{st.id}/{segment_key}", filename, data, content_type=mime)

    mode = source_mode if source_mode in {"mic_recording", "uploaded_file"} else "uploaded_file"
    seg.source_mode = mode
    if mode == "mic_recording":
        seg.recorded_audio_storage_key = key
    else:
        seg.uploaded_audio_storage_key = key
    seg.active_audio_storage_key = key
    seg.active_audio_filename = filename
    seg.active_audio_mime_type = mime
    seg.file_size_bytes = len(data)
    seg.raw_duration_sec = dur or seg.expected_duration_sec
    seg.trim_start_sec = max(0.0, float(trim_start_sec or 0.0))
    seg.trim_end_sec = float(trim_end_sec) if (trim_end_sec and trim_end_sec > seg.trim_start_sec) else None
    if voice_role:
        seg.voice_role = voice_role.strip()
    if presenter_name:
        seg.presenter_name = presenter_name.strip()
        if segment_key == "anchor_intro" and st.breaking_package:
            st.breaking_package.presenter_name = seg.presenter_name
            st.breaking_package.anchor_name = seg.presenter_name
        elif segment_key == "field_reporter" and st.breaking_package:
            st.breaking_package.reporter_name = seg.presenter_name
    seg.presenter_id = current_user.id
    seg.recording_status = "completed"
    seg.updated_by_id = current_user.id

    if st.breaking_package:
        compute_production_breakdown(st, st.breaking_package)

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="breaking_segment_audio_saved",
        entity_type="breaking_voice_segment",
        entity_id=seg.id,
        details={"story_id": st.id, "segment_key": segment_key, "mode": mode, "duration_sec": seg.raw_duration_sec},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.post("/stories/{story_id}/segments/{segment_key}/footage", status_code=status.HTTP_201_CREATED)
def upload_segment_footage(
    story_id: str,
    segment_key: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload actual presenter or field reporter video/image footage for a specific voice segment."""
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    seg = _get_or_init_segment(db, st, segment_key)

    data, media_type, mime, filename = storage_service.validate_and_read_upload(file, allow_images=True, allow_videos=True)
    key = storage_service.save_bytes(f"breaking_segment_footage/{st.id}/{segment_key}", filename, data, content_type=mime)

    seg.footage_storage_key = key
    seg.footage_filename = filename
    seg.footage_mime_type = mime
    seg.footage_media_type = media_type
    seg.updated_by_id = current_user.id

    if st.breaking_package:
        compute_production_breakdown(st, st.breaking_package)
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.delete("/stories/{story_id}/segments/{segment_key}/audio")
def delete_segment_voice_audio(
    story_id: str,
    segment_key: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete recording for ONLY the target segment without modifying any other slots."""
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    seg = _get_or_init_segment(db, st, segment_key)

    seg.source_mode = "pending"
    seg.active_audio_storage_key = None
    seg.active_audio_filename = None
    seg.active_audio_mime_type = None
    seg.file_size_bytes = 0
    seg.raw_duration_sec = None
    seg.trim_start_sec = 0.0
    seg.trim_end_sec = None
    seg.recording_status = "pending"
    seg.updated_by_id = current_user.id

    if st.breaking_package:
        compute_production_breakdown(st, st.breaking_package)
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


# ---------------------------------------------------------------------------
# BACKGROUND MUSIC & SOUND EFFECTS TRACKS
# ---------------------------------------------------------------------------

@router.post("/stories/{story_id}/audio-tracks", status_code=status.HTTP_201_CREATED)
def add_studio_audio_track(
    story_id: str,
    track_type: str = Form("dramatic_bgm"),
    title: str | None = Form(None),
    volume: float = Form(0.18),
    start_time_sec: float = Form(0.0),
    end_time_sec: float | None = Form(None),
    fade_in_sec: float = Form(0.35),
    fade_out_sec: float = Form(0.6),
    use_preset: bool = Form(False),
    file: UploadFile | None = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    if not st.breaking_package:
        raise HTTPException(status_code=404, detail="Breaking news package not found")

    allowed_types = {"breaking_alert", "intro_music", "dramatic_bgm", "transition_sfx", "funny_sfx", "closing_music"}
    if track_type not in allowed_types:
        raise HTTPException(status_code=400, detail=f"Invalid track_type. Allowed: {', '.join(sorted(allowed_types))}")

    clamped_vol = max(0.02, min(0.32, float(volume)))

    if file is not None:
        data, mime, filename = storage_service.validate_and_read_audio_upload(file)
        dur = _probe_audio_duration(data, filename) or 4.0
        source_kind = "uploaded"
    elif use_preset:
        data, dur = generate_studio_instrumental_wav(track_type)
        mime = "audio/wav"
        filename = f"studio_{track_type}.wav"
        source_kind = "studio_preset_instrumental"
    else:
        raise HTTPException(status_code=400, detail="Upload a licensed/original sound file or select use_preset=true.")

    key = storage_service.save_bytes(f"breaking_bgm/{st.id}", filename, data, content_type=mime)
    preset_label = PRESET_META.get(track_type, ("Studio Audio Track", dur, clamped_vol))[0]
    track = BreakingNewsAudioTrack(
        breaking_package_id=st.breaking_package.id,
        story_id=st.id,
        track_type=track_type,
        title=(title or "").strip() or preset_label,
        source_kind=source_kind,
        storage_key=key,
        original_filename=filename,
        mime_type=mime,
        file_size_bytes=len(data),
        duration_sec=dur,
        volume=clamped_vol,
        start_time_sec=max(0.0, float(start_time_sec or 0.0)),
        end_time_sec=float(end_time_sec) if (end_time_sec and end_time_sec > start_time_sec) else None,
        fade_in_sec=max(0.0, float(fade_in_sec or 0.35)),
        fade_out_sec=max(0.0, float(fade_out_sec or 0.6)),
        is_enabled=True,
        uploaded_by_id=current_user.id,
    )
    db.add(track)
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.put("/stories/{story_id}/audio-tracks/{track_id}")
def update_studio_audio_track(
    story_id: str,
    track_id: str,
    payload: AudioTrackUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    tr = db.query(BreakingNewsAudioTrack).filter(
        BreakingNewsAudioTrack.id == track_id, BreakingNewsAudioTrack.story_id == story_id
    ).first()
    if not tr:
        raise HTTPException(status_code=404, detail="Audio track not found")

    if payload.title is not None:
        tr.title = payload.title.strip() or tr.title
    if payload.volume is not None:
        tr.volume = max(0.01, min(0.32, float(payload.volume)))
    if payload.start_time_sec is not None:
        tr.start_time_sec = payload.start_time_sec
    if payload.end_time_sec is not None:
        tr.end_time_sec = payload.end_time_sec
    if payload.fade_in_sec is not None:
        tr.fade_in_sec = payload.fade_in_sec
    if payload.fade_out_sec is not None:
        tr.fade_out_sec = payload.fade_out_sec
    if payload.is_enabled is not None:
        tr.is_enabled = payload.is_enabled

    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.delete("/stories/{story_id}/audio-tracks/{track_id}")
def delete_studio_audio_track(
    story_id: str,
    track_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    tr = db.query(BreakingNewsAudioTrack).filter(
        BreakingNewsAudioTrack.id == track_id, BreakingNewsAudioTrack.story_id == story_id
    ).first()
    if not tr:
        raise HTTPException(status_code=404, detail="Audio track not found")
    db.delete(tr)
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


# ---------------------------------------------------------------------------
# FEMALE ANCHOR VOICE LIBRARY
# ---------------------------------------------------------------------------

@router.get("/voice-library")
def list_voice_library(
    category: str | None = None,
    language: str | None = None,
    approved_only: bool = False,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(AnchorVoiceLibraryItem).filter(AnchorVoiceLibraryItem.is_active.is_(True))
    if category and category != "all":
        q = q.filter(AnchorVoiceLibraryItem.category == category)
    if language and language != "all":
        q = q.filter(AnchorVoiceLibraryItem.language == language)
    if approved_only:
        q = q.filter(AnchorVoiceLibraryItem.approval_status == "approved")
    items = q.order_by(AnchorVoiceLibraryItem.created_at.desc()).all()
    return [_serialize_voice_item(i) for i in items]


@router.post("/voice-library", status_code=status.HTTP_201_CREATED)
def upload_voice_library_item(
    title: str = Form(...),
    language: str = Form("kn-en"),
    category: str = Form(...),
    anchor_name: str = Form(...),
    file: UploadFile = File(...),
    actor: User = Depends(require_roles("editor", "presenter")),
    db: Session = Depends(get_db),
):
    data, mime, filename = storage_service.validate_and_read_audio_upload(file)
    dur = _probe_audio_duration(data, filename)
    key = storage_service.save_bytes(f"voice_library/{category}", filename, data, content_type=mime)
    is_editor = bool({"editor", "admin"}.intersection(set(actor.role_names)))
    item = AnchorVoiceLibraryItem(
        title=title.strip(),
        language=language,
        category=category,
        anchor_name=anchor_name.strip(),
        uploaded_by_id=actor.id,
        storage_key=key,
        original_filename=filename,
        mime_type=mime,
        file_size_bytes=len(data),
        duration_sec=dur,
        approval_status="approved" if is_editor else "pending",
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _serialize_voice_item(item)


@router.put("/voice-library/{item_id}/approval")
def update_voice_library_approval(
    item_id: str,
    payload: VoiceLibraryApprovalRequest,
    _editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    item = db.query(AnchorVoiceLibraryItem).filter(AnchorVoiceLibraryItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Voice library recording not found")
    item.approval_status = payload.approval_status
    db.commit()
    return _serialize_voice_item(item)


# ---------------------------------------------------------------------------
# STORY-SPECIFIC FEMALE ANCHOR BOOTH & FINAL MP4 ASSEMBLY
# ---------------------------------------------------------------------------

@router.get("/pending-recordings")
def list_pending_anchor_recordings(
    _user: User = Depends(require_roles("presenter", "editor")),
    db: Session = Depends(get_db),
):
    stories = (
        db.query(NewsStory)
        .join(BreakingNewsPackage, BreakingNewsPackage.story_id == NewsStory.id)
        .options(
            joinedload(NewsStory.scripts),
            joinedload(NewsStory.media_items),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.voice_segments),
            joinedload(NewsStory.breaking_package).joinedload(BreakingNewsPackage.audio_tracks),
        )
        .filter(NewsStory.is_deleted.is_(False))
        .order_by(NewsStory.created_at.desc())
        .all()
    )
    return [
        {
            **serialize_story(st, include_timeline=False),
            "breaking_package": _serialize_breaking_package(st.breaking_package, st),
        }
        for st in stories
    ]


@router.post("/stories/{story_id}/audio", status_code=status.HTTP_201_CREATED)
def upload_story_anchor_audio(
    story_id: str,
    request: Request,
    file: UploadFile = File(...),
    anchor_name: str = Form("Ananya Rao (Female Anchor)"),
    current_user: User = Depends(require_roles("presenter", "editor")),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    if not st.breaking_package:
        raise HTTPException(status_code=404, detail="Breaking news package not initialized")

    data, mime, filename = storage_service.validate_and_read_audio_upload(file)
    dur = _probe_audio_duration(data, filename)
    key = storage_service.save_bytes(f"breaking_audio/{st.id}", filename, data, content_type=mime)

    pkg = st.breaking_package
    pkg.anchor_name = anchor_name.strip() or current_user.full_name
    pkg.presenter_name = pkg.anchor_name
    pkg.anchor_user_id = current_user.id
    pkg.story_audio_storage_key = key
    pkg.story_audio_filename = filename
    pkg.story_audio_mime_type = mime
    pkg.story_audio_duration_sec = dur
    pkg.story_audio_status = "submitted"
    pkg.production_status = "VOICE_RECORDING_IN_PROGRESS"
    pkg.render_current_step = "Human female anchor audio submitted for editor review"

    notify_role(
        db,
        role_name="editor",
        event_type="anchor_audio_submitted",
        title="Female Anchor Audio Submitted",
        message=f"{pkg.anchor_name} recorded narration for {st.case_code}. Listen & approve to assemble video.",
        link_url=f"/breaking-news/studio/{st.id}",
    )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="breaking_anchor_audio_uploaded",
        entity_type="breaking_news_package",
        entity_id=pkg.id,
        details={"story_id": st.id, "duration_sec": dur},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.post("/stories/{story_id}/audio/review")
def review_story_anchor_audio(
    story_id: str,
    payload: StoryAudioReviewRequest,
    editor: User = Depends(require_roles("editor")),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    pkg = st.breaking_package
    if not pkg or not pkg.story_audio_storage_key:
        raise HTTPException(status_code=400, detail="VOICE RECORDING PENDING – Please record or upload genuine human narration.")

    pkg.story_audio_status = payload.decision
    pkg.story_audio_notes = payload.notes

    if payload.decision == "approved":
        pkg.production_status = "VOICE_RECORDING_COMPLETED"
        pkg.render_current_step = "Female anchor audio approved — ready for 1080p MP4 assembly"
    elif payload.decision == "revision_requested":
        pkg.production_status = "VOICE_RECORDING_PENDING"
        pkg.render_current_step = f"Retake requested: {payload.notes or 'Please re-record narration.'}"
        if pkg.anchor_user_id:
            notify_user(
                db,
                user_id=pkg.anchor_user_id,
                event_type="audio_retake_requested",
                title="Anchor Narration Retake Requested",
                message=f"Retake requested for {st.case_code}: {payload.notes}",
                link_url=f"/presenter/breaking-audio/{st.id}",
            )
    else:
        pkg.production_status = "REJECTED"

    db.commit()

    if payload.decision == "approved" and payload.auto_assemble:
        bind = db.get_bind()
        factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
        t = threading.Thread(target=execute_breaking_video_render, args=(st.id, factory), daemon=True)
        t.start()

    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.put("/stories/{story_id}/library-audio")
def attach_library_audio(
    story_id: str,
    payload: AttachLibraryAudioRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    if not st.breaking_package:
        raise HTTPException(status_code=404, detail="Breaking news package not found")
    st.breaking_package.intro_library_audio_id = payload.intro_library_audio_id
    st.breaking_package.closing_library_audio_id = payload.closing_library_audio_id
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)


@router.post("/stories/{story_id}/assemble", status_code=status.HTTP_202_ACCEPTED)
def assemble_breaking_video(
    story_id: str,
    payload: AssembleRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    st = _load_breaking_story(db, story_id)
    _authorize_story_studio(st, current_user)
    pkg = st.breaking_package
    if not pkg:
        raise HTTPException(status_code=404, detail="Breaking news package not found")

    breakdown = compute_production_breakdown(st, pkg)
    if not breakdown["has_any_human_voice"]:
        raise HTTPException(
            status_code=400,
            detail="VOICE RECORDING PENDING – Please record or upload genuine human narration. Female Anchor Voice Recording Pending.",
        )

    if payload and payload.target_resolution in {"1920x1080", "1280x720"}:
        pkg.target_resolution = payload.target_resolution
    if payload and payload.target_fps in {25, 30}:
        pkg.target_fps = payload.target_fps

    pkg.production_status = "VIDEO_RENDERING"
    pkg.render_progress_percent = 2
    pkg.render_current_step = f"Queued for {pkg.target_resolution} MP4 FFmpeg assembly"
    pkg.render_error_message = None
    db.commit()

    bind = db.get_bind()
    factory = sessionmaker(autocommit=False, autoflush=False, bind=bind)
    t = threading.Thread(target=execute_breaking_video_render, args=(st.id, factory), daemon=True)
    t.start()

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="breaking_video_render_triggered",
        entity_type="breaking_news_package",
        entity_id=pkg.id,
        details={"story_id": st.id, "resolution": pkg.target_resolution},
    )
    db.commit()
    st = _load_breaking_story(db, story_id)
    return _serialize_breaking_package(st.breaking_package, st)
