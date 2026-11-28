from dataclasses import dataclass
from typing import Any
from sqlalchemy.orm import Session

from app.models.news import NewsStory
from app.models.production import PresenterAssignment, Programme

# Simplified 3-Step Instant News Publishing Workflow
WORKFLOW_STAGES: list[tuple[str, str]] = [
    ("SUBMITTED", "Step 1: User Submits News"),
    ("READY_FOR_REVIEW", "Step 2: AI Prepares News Package"),
    ("PUBLISHED", "Step 3: Editor Approves & Publishes"),
]

STAGE_INDEX = {code: idx for idx, (code, _) in enumerate(WORKFLOW_STAGES)}

# Map any legacy stage codes cleanly into the 3-step publishing model
LEGACY_STAGE_MAP = {
    "story_submitted": "SUBMITTED",
    "editorial_review": "SUBMITTED",
    "script_generation": "READY_FOR_REVIEW",
    "script_approval": "READY_FOR_REVIEW",
    "programme_planning": "READY_FOR_REVIEW",
    "presenter_assignment": "READY_FOR_REVIEW",
    "recording_assignments_issued": "READY_FOR_REVIEW",
    "presenter_recordings_submitted": "READY_FOR_REVIEW",
    "recording_review": "READY_FOR_REVIEW",
    "corrections_requested": "READY_FOR_REVIEW",
    "recordings_approved": "READY_FOR_REVIEW",
    "video_production_initiated": "READY_FOR_REVIEW",
    "rendering_completed": "READY_FOR_REVIEW",
    "final_editorial_review": "READY_FOR_REVIEW",
    "broadcast_approved": "PUBLISHED",
    "published": "PUBLISHED",
}


def normalize_stage(stage: str) -> str:
    if stage in STAGE_INDEX:
        return stage
    return LEGACY_STAGE_MAP.get(stage, "SUBMITTED")


@dataclass
class RenderReadiness:
    ready: bool
    missing_segments: list[str]
    pending_segments: list[str]
    approved_count: int
    mandatory_count: int


def check_programme_render_readiness(programme: Programme) -> RenderReadiness:
    missing: list[str] = []
    pending: list[str] = []
    approved_count = 0
    mandatory_count = 0

    for seg in programme.segments:
        if seg.is_omitted:
            continue
        if seg.segment_type in ("channel_opening", "channel_closing", "media_insert"):
            continue
        if not seg.is_mandatory:
            continue

        mandatory_count += 1
        assignment = seg.assignment
        if not assignment:
            missing.append(seg.title)
            continue

        has_approved = any(r.status == "approved" and not r.is_deleted for r in assignment.recordings)
        if assignment.status in ("approved", "included_in_final_broadcast") and has_approved:
            approved_count += 1
        else:
            pending.append(f"{seg.title} ({assignment.status})")

    ready = mandatory_count > 0 and len(missing) == 0 and len(pending) == 0
    return RenderReadiness(
        ready=ready,
        missing_segments=missing,
        pending_segments=pending,
        approved_count=approved_count,
        mandatory_count=mandatory_count,
    )


def build_production_timeline(story: NewsStory, db: Session | None = None) -> dict[str, Any]:
    norm_stage = normalize_stage(story.workflow_stage)
    current_idx = STAGE_INDEX.get(norm_stage, 0)
    programme = story.programme
    assignments: list[PresenterAssignment] = programme.assignments if programme else []

    assigned_people = []
    seen_ids = set()
    for a in assignments:
        if a.presenter and a.presenter.id not in seen_ids:
            seen_ids.add(a.presenter.id)
            assigned_people.append(
                {
                    "presenter_id": a.presenter.id,
                    "display_name": a.presenter.display_name,
                    "role_name": a.role_name,
                    "status": a.status,
                    "deadline_at": a.deadline_at.isoformat() if a.deadline_at else None,
                }
            )

    steps = []
    for idx, (code, label) in enumerate(WORKFLOW_STAGES):
        if idx < current_idx or (norm_stage == "PUBLISHED" and code == "PUBLISHED"):
            state = "completed"
        elif idx == current_idx:
            state = "in_progress"
        else:
            state = "pending"
        steps.append({"stage_code": code, "label": label, "order": idx + 1, "state": state})

    if norm_stage == "PUBLISHED":
        progress = 100
    elif norm_stage == "READY_FOR_REVIEW":
        progress = 67
    else:
        progress = 33

    return {
        "current_stage": norm_stage,
        "current_stage_label": dict(WORKFLOW_STAGES).get(norm_stage, norm_stage),
        "progress_percent": progress,
        "stages": steps,
        "assigned_people": assigned_people,
    }


def advance_story_stage(story: NewsStory, target_stage: str) -> None:
    norm = normalize_stage(target_stage)
    if norm in STAGE_INDEX:
        story.workflow_stage = norm
