from typing import Any
from app.models.editorial import NewsScript
from app.models.news import NewsCategory, NewsStory
from app.models.production import (
    FinalBroadcast,
    PresenterAssignment,
    Programme,
    ProgrammeSegment,
    Recording,
    RenderJob,
)
from app.models.user import PresenterProfile, User
from app.services.storage import storage_service
from app.services.workflow import build_production_timeline, check_programme_render_readiness


def serialize_presenter(p: PresenterProfile | None) -> dict[str, Any] | None:
    if not p:
        return None
    return {
        "id": p.id,
        "user_id": p.user_id,
        "display_name": p.display_name,
        "profile_photo_url": storage_service.get_signed_url(p.profile_photo_key) if p.profile_photo_key else None,
        "primary_role": p.primary_role,
        "roles_supported": p.roles_supported or [],
        "bio": p.bio,
        "experience_notes": p.experience_notes,
        "is_available": p.is_available,
        "approval_status": p.approval_status,
        "total_recordings_count": p.total_recordings_count,
    }


def serialize_user(u: User) -> dict[str, Any]:
    return {
        "id": u.id,
        "email": u.email,
        "username": u.username,
        "full_name": u.full_name,
        "is_active": u.is_active,
        "roles": u.role_names,
        "presenter_profile": serialize_presenter(u.presenter_profile),
        "created_at": u.created_at,
    }


def serialize_script(s: NewsScript) -> dict[str, Any]:
    return {
        "id": s.id,
        "story_id": s.story_id,
        "ai_provider": s.ai_provider,
        "status": s.status,
        "current_version_number": s.current_version_number,
        "headline": s.headline,
        "secondary_headline": s.secondary_headline,
        "category_label": s.category_label,
        "story_summary": s.story_summary,
        "full_article": s.full_article or s.story_summary,
        "anchor_1_dialogue": s.anchor_1_dialogue,
        "anchor_2_dialogue": s.anchor_2_dialogue,
        "reporter_dialogue": s.reporter_dialogue,
        "newsroom_discussion": s.newsroom_discussion,
        "interview_questions": s.interview_questions,
        "panelist_talking_points": s.panelist_talking_points,
        "closing_statement": s.closing_statement,
        "lower_third_captions": s.lower_third_captions,
        "broadcast_graphics_text": s.broadcast_graphics_text or [],
        "breaking_ticker": s.breaking_ticker,
        "video_segment_descriptions": s.video_segment_descriptions,
        "suggested_programme_sequence": s.suggested_programme_sequence,
        "fact_vs_comedy_note": s.fact_vs_comedy_note,
        "approved_at": s.approved_at,
        "created_at": s.created_at,
        "updated_at": s.updated_at,
    }


def serialize_story(story: NewsStory, include_timeline: bool = True) -> dict[str, Any]:
    scripts = sorted(story.scripts, key=lambda sc: sc.created_at, reverse=True)
    latest_script = serialize_script(scripts[0]) if scripts else None
    media_items = [
        {
            "id": m.id,
            "media_type": m.media_type,
            "original_filename": m.original_filename,
            "mime_type": m.mime_type,
            "file_size_bytes": m.file_size_bytes,
            "signed_url": storage_service.get_signed_url(m.storage_key),
            "caption": m.caption,
            "created_at": m.created_at,
        }
        for m in story.media_items
        if not m.is_deleted
    ]
    return {
        "id": story.id,
        "case_code": story.case_code,
        "author_id": story.author_id,
        "title": story.title,
        "friend_display_name": story.friend_display_name,
        "incident_description": story.incident_description,
        "department": story.department,
        "category_slug": story.category.slug if story.category else story.department,
        "category_name": story.category.name if story.category else story.department,
        "broadcast_format": story.broadcast_format,
        "incident_date": story.incident_date,
        "location_description": story.location_description,
        "additional_context": story.additional_context,
        "preferred_duration_sec": story.preferred_duration_sec,
        "presenter_preferences": story.presenter_preferences,
        "department_metadata": story.department_metadata or {},
        "workflow_stage": story.workflow_stage,
        "status_notes": story.status_notes,
        "is_featured": story.is_featured,
        "view_count": getattr(story, "view_count", 0) or 0,
        "published_by_id": story.published_by_id,
        "published_by_name": story.published_by.full_name if story.published_by else None,
        "published_at": story.published_at,
        "media_items": media_items,
        "latest_script": latest_script,
        "programme_id": story.programme.id if story.programme else None,
        "published_broadcast_slug": (
            story.programme.final_broadcast.slug
            if story.programme and story.programme.final_broadcast and story.programme.final_broadcast.is_published
            else None
        ),
        "breaking_package": (
            {
                "id": story.breaking_package.id,
                "preferred_language": story.breaking_package.preferred_language,
                "urgency_level": story.breaking_package.urgency_level,
                "production_status": story.breaking_package.production_status,
                "anchor_name": story.breaking_package.anchor_name,
                "story_audio_status": story.breaking_package.story_audio_status,
                "has_genuine_human_audio": bool(
                    story.breaking_package.story_audio_storage_key
                    and story.breaking_package.story_audio_status == "approved"
                ),
                "assembled_video_url": (
                    storage_service.get_signed_url(story.breaking_package.assembled_video_storage_key)
                    if story.breaking_package.assembled_video_storage_key
                    else None
                ),
                "assembled_thumbnail_url": (
                    storage_service.get_signed_url(story.breaking_package.assembled_thumbnail_storage_key)
                    if story.breaking_package.assembled_thumbnail_storage_key
                    else None
                ),
                "assembled_duration_sec": story.breaking_package.assembled_duration_sec,
                "render_progress_percent": story.breaking_package.render_progress_percent,
                "render_current_step": story.breaking_package.render_current_step,
            }
            if getattr(story, "breaking_package", None) is not None
            else None
        ),
        "timeline": build_production_timeline(story) if include_timeline else None,
        "created_at": story.created_at,
        "updated_at": story.updated_at,
    }


def serialize_recording(r: Recording) -> dict[str, Any]:
    return {
        "id": r.id,
        "assignment_id": r.assignment_id,
        "presenter_id": r.presenter_id,
        "version_number": r.version_number,
        "source_mode": r.source_mode,
        "original_filename": r.original_filename,
        "mime_type": r.mime_type,
        "file_size_bytes": r.file_size_bytes,
        "duration_sec": r.duration_sec,
        "status": r.status,
        "is_selected_for_broadcast": r.is_selected_for_broadcast,
        "is_locked": r.is_locked,
        "signed_url": storage_service.get_signed_url(r.storage_key),
        "reviews": [
            {
                "id": rev.id,
                "reviewer_id": rev.reviewer_id,
                "decision": rev.decision,
                "notes": rev.notes,
                "created_at": rev.created_at,
            }
            for rev in r.reviews
        ],
        "created_at": r.created_at,
    }


def serialize_assignment(a: PresenterAssignment) -> dict[str, Any]:
    return {
        "id": a.id,
        "programme_id": a.programme_id,
        "programme_title": a.programme.title if a.programme else "",
        "department": a.programme.story.department if a.programme and a.programme.story else "",
        "segment_id": a.segment_id,
        "segment_title": a.segment.title if a.segment else "",
        "segment_type": a.segment.segment_type if a.segment else "",
        "presenter_id": a.presenter_id,
        "presenter_name": a.presenter.display_name if a.presenter else "",
        "role_name": a.role_name,
        "recording_instructions": a.recording_instructions,
        "script_text": a.script_text,
        "expected_duration_sec": a.expected_duration_sec,
        "deadline_at": a.deadline_at,
        "status": a.status,
        "is_locked": a.is_locked,
        "recordings": [serialize_recording(r) for r in a.recordings if not r.is_deleted],
        "created_at": a.created_at,
    }


def serialize_render_job(j: RenderJob) -> dict[str, Any]:
    return {
        "id": j.id,
        "programme_id": j.programme_id,
        "render_profile": j.render_profile,
        "status": j.status,
        "progress_percent": j.progress_percent,
        "current_step": j.current_step,
        "output_url": storage_service.get_signed_url(j.output_storage_key) if j.output_storage_key else None,
        "thumbnail_url": storage_service.get_signed_url(j.thumbnail_storage_key) if j.thumbnail_storage_key else None,
        "output_duration_sec": j.output_duration_sec,
        "output_resolution": j.output_resolution,
        "render_log": j.render_log or [],
        "error_message": j.error_message,
        "created_at": j.created_at,
        "completed_at": j.completed_at,
    }


def serialize_programme(p: Programme) -> dict[str, Any]:
    readiness = check_programme_render_readiness(p)
    segments_data = []
    for s in sorted(p.segments, key=lambda x: x.sequence_order):
        segments_data.append(
            {
                "id": s.id,
                "segment_type": s.segment_type,
                "title": s.title,
                "sequence_order": s.sequence_order,
                "duration_sec": s.duration_sec,
                "layout_mode": s.layout_mode,
                "lower_third_title": s.lower_third_title,
                "lower_third_subtitle": s.lower_third_subtitle,
                "script_excerpt": s.script_excerpt,
                "media_asset_id": s.media_asset_id,
                "is_mandatory": s.is_mandatory,
                "is_omitted": s.is_omitted,
                "omission_reason": s.omission_reason,
                "assignment": serialize_assignment(s.assignment) if s.assignment else None,
            }
        )

    disc = None
    if p.discussion_session:
        disc = {
            "id": p.discussion_session.id,
            "topic": p.discussion_session.topic,
            "recording_mode": p.discussion_session.recording_mode,
            "shared_recording_id": p.discussion_session.shared_recording_id,
            "moderator_instructions": p.discussion_session.moderator_instructions,
            "participants": [
                {
                    "id": part.id,
                    "presenter_id": part.presenter_id,
                    "assignment_id": part.assignment_id,
                    "panel_role": part.panel_role,
                    "speaking_order": part.speaking_order,
                    "dialogue_prompt": part.dialogue_prompt,
                    "questions_to_answer": part.questions_to_answer,
                    "recording_instructions": part.recording_instructions,
                }
                for part in p.discussion_session.participants
            ],
        }

    return {
        "id": p.id,
        "story_id": p.story_id,
        "title": p.title,
        "template_code": p.template_code,
        "status": p.status,
        "ticker_text": p.ticker_text,
        "background_music_level": p.background_music_level,
        "target_resolution": p.target_resolution,
        "is_broadcast_approved": p.is_broadcast_approved,
        "approved_at": p.approved_at,
        "render_readiness": {
            "ready": readiness.ready,
            "missing_segments": readiness.missing_segments,
            "pending_segments": readiness.pending_segments,
            "approved_count": readiness.approved_count,
            "mandatory_count": readiness.mandatory_count,
        },
        "segments": segments_data,
        "discussion_session": disc,
        "render_jobs": [serialize_render_job(j) for j in p.render_jobs],
        "final_broadcast": serialize_broadcast(p.final_broadcast) if p.final_broadcast else None,
        "story": serialize_story(p.story, include_timeline=True) if p.story else None,
        "created_at": p.created_at,
        "updated_at": p.updated_at,
    }


def serialize_broadcast(b: FinalBroadcast) -> dict[str, Any]:
    return {
        "id": b.id,
        "programme_id": b.programme_id,
        "slug": b.slug,
        "headline": b.headline,
        "description": b.description,
        "category_slug": b.category_slug,
        "category_name": b.category_name,
        "video_url": storage_service.get_signed_url(b.video_storage_key),
        "download_url": storage_service.get_signed_url(b.video_storage_key, download=True) if b.allow_download else None,
        "thumbnail_url": storage_service.get_signed_url(b.thumbnail_storage_key) if b.thumbnail_storage_key else None,
        "duration_sec": b.duration_sec,
        "presenter_credits": b.presenter_credits or [],
        "fiction_disclaimer": b.fiction_disclaimer,
        "allow_download": b.allow_download,
        "is_published": b.is_published,
        "view_count": b.view_count,
        "download_count": b.download_count,
        "published_at": b.published_at,
    }
