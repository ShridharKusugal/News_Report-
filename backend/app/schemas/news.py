from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class NewsCategoryOut(BaseModel):
    id: str
    slug: str
    name: str
    department_code: str
    description: str
    badge_color: str
    default_template: str
    is_active: bool


class StoryMediaOut(BaseModel):
    id: str
    media_type: str
    original_filename: str
    mime_type: str
    file_size_bytes: int
    signed_url: str
    caption: Optional[str] = None
    created_at: datetime


class StoryCreateRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)
    friend_display_name: str = Field(min_length=1, max_length=120)
    incident_description: str = Field(min_length=15, max_length=5000)
    category_slug: str
    department: str
    broadcast_format: str = "full_bulletin"
    incident_date: Optional[str] = None
    location_description: Optional[str] = None
    additional_context: Optional[str] = None
    preferred_duration_sec: int = Field(default=120, ge=30, le=900)
    presenter_preferences: Optional[str] = None
    department_metadata: dict[str, Any] = Field(default_factory=dict)

    media_permission_confirmed: bool
    comedy_fiction_acknowledged: bool
    non_defamatory_confirmed: bool


class ScriptUpdateRequest(BaseModel):
    headline: str = Field(min_length=4, max_length=220)
    secondary_headline: str = Field(min_length=4, max_length=260)
    category_label: str
    story_summary: str
    full_article: str = ""
    anchor_1_dialogue: str
    anchor_2_dialogue: str
    reporter_dialogue: str
    newsroom_discussion: dict[str, Any]
    interview_questions: list[str]
    panelist_talking_points: list[str]
    closing_statement: str
    lower_third_captions: list[dict[str, Any]]
    broadcast_graphics_text: list[str] = Field(default_factory=list)
    breaking_ticker: str
    video_segment_descriptions: list[str]
    suggested_programme_sequence: list[dict[str, Any]]
    fact_vs_comedy_note: str = ""
    change_summary: str = "Editorial revision"


class ScriptOut(BaseModel):
    id: str
    story_id: str
    ai_provider: str
    status: str
    current_version_number: int
    headline: str
    secondary_headline: str
    category_label: str
    story_summary: str
    full_article: str = ""
    anchor_1_dialogue: str
    anchor_2_dialogue: str
    reporter_dialogue: str
    newsroom_discussion: dict[str, Any]
    interview_questions: list[str]
    panelist_talking_points: list[str]
    closing_statement: str
    lower_third_captions: list[dict[str, Any]]
    broadcast_graphics_text: list[str] = Field(default_factory=list)
    breaking_ticker: str
    video_segment_descriptions: list[str]
    suggested_programme_sequence: list[dict[str, Any]]
    fact_vs_comedy_note: str
    approved_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class EditorialCommentCreate(BaseModel):
    target_type: str = "story"
    target_id: Optional[str] = None
    body: str = Field(min_length=2, max_length=2000)
    is_internal: bool = True


class StoryOut(BaseModel):
    id: str
    case_code: str
    author_id: str
    title: Optional[str] = None
    friend_display_name: str
    incident_description: str
    department: str
    category_slug: str
    category_name: str
    broadcast_format: str
    incident_date: Optional[str] = None
    location_description: Optional[str] = None
    additional_context: Optional[str] = None
    preferred_duration_sec: int
    presenter_preferences: Optional[str] = None
    department_metadata: dict[str, Any]
    workflow_stage: str
    status_notes: Optional[str] = None
    is_featured: bool
    published_by_id: Optional[str] = None
    published_by_name: Optional[str] = None
    published_at: Optional[datetime] = None
    media_items: list[StoryMediaOut] = Field(default_factory=list)
    latest_script: Optional[ScriptOut] = None
    programme_id: Optional[str] = None
    timeline: Optional[dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime
