from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class PresenterCreateOrUpdate(BaseModel):
    display_name: str = Field(min_length=2, max_length=120)
    primary_role: str
    roles_supported: list[str] = Field(default_factory=list)
    bio: str = ""
    experience_notes: str = ""
    is_available: bool = True


class SegmentCreateOrUpdate(BaseModel):
    id: Optional[str] = None
    segment_type: str
    title: str = Field(min_length=2, max_length=160)
    sequence_order: int = Field(ge=1)
    duration_sec: int = Field(ge=3, le=600)
    layout_mode: str = "presenter_full"
    lower_third_title: str = ""
    lower_third_subtitle: str = ""
    script_excerpt: str = ""
    media_asset_id: Optional[str] = None
    is_mandatory: bool = True
    is_omitted: bool = False
    omission_reason: Optional[str] = None


class ProgrammeSegmentsReorderRequest(BaseModel):
    segments: list[SegmentCreateOrUpdate]


class ProgrammeUpdateRequest(BaseModel):
    title: Optional[str] = None
    template_code: Optional[str] = None
    ticker_text: Optional[str] = None
    target_resolution: Optional[str] = None
    background_music_level: Optional[float] = Field(default=None, ge=0.0, le=0.5)


class AssignmentCreateRequest(BaseModel):
    segment_id: str
    presenter_id: str
    role_name: str
    script_text: str = Field(min_length=5)
    recording_instructions: str = ""
    expected_duration_sec: int = Field(default=30, ge=5, le=600)
    deadline_at: Optional[datetime] = None


class DiscussionParticipantInput(BaseModel):
    presenter_id: str
    panel_role: str
    speaking_order: int = Field(ge=1)
    dialogue_prompt: str
    questions_to_answer: list[str] = Field(default_factory=list)
    recording_instructions: str = ""


class DiscussionSessionSetupRequest(BaseModel):
    topic: str = Field(min_length=5, max_length=240)
    recording_mode: str = Field(pattern="^(individual|group)$")
    moderator_instructions: str = ""
    participants: list[DiscussionParticipantInput] = Field(default_factory=list)


class RecordingReviewRequest(BaseModel):
    decision: str = Field(pattern="^(approved|revision_requested|rejected|reopened)$")
    notes: str = ""


class RenderTriggerRequest(BaseModel):
    render_profile: str = Field(default="preview", pattern="^(preview|broadcast_1080p)$")


class PublishBroadcastRequest(BaseModel):
    headline: Optional[str] = None
    description: Optional[str] = None
    allow_download: bool = True
    is_featured: bool = False


class RecordingOut(BaseModel):
    id: str
    assignment_id: str
    presenter_id: str
    version_number: int
    source_mode: str
    original_filename: str
    mime_type: str
    file_size_bytes: int
    duration_sec: Optional[float] = None
    status: str
    is_selected_for_broadcast: bool
    is_locked: bool
    signed_url: str
    reviews: list[dict[str, Any]] = Field(default_factory=list)
    created_at: datetime


class AssignmentOut(BaseModel):
    id: str
    programme_id: str
    programme_title: str
    department: str
    segment_id: str
    segment_title: str
    segment_type: str
    presenter_id: str
    presenter_name: str
    role_name: str
    recording_instructions: str
    script_text: str
    expected_duration_sec: int
    deadline_at: Optional[datetime] = None
    status: str
    is_locked: bool
    recordings: list[RecordingOut] = Field(default_factory=list)
    created_at: datetime


class RenderJobOut(BaseModel):
    id: str
    programme_id: str
    render_profile: str
    status: str
    progress_percent: int
    current_step: str
    output_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    output_duration_sec: Optional[float] = None
    output_resolution: Optional[str] = None
    render_log: list[str] = Field(default_factory=list)
    error_message: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class FinalBroadcastOut(BaseModel):
    id: str
    programme_id: str
    slug: str
    headline: str
    description: str
    category_slug: str
    category_name: str
    video_url: str
    download_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration_sec: float
    presenter_credits: list[str]
    fiction_disclaimer: str
    allow_download: bool
    is_published: bool
    view_count: int
    download_count: int
    published_at: Optional[datetime] = None
