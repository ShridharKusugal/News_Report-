from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class StudentOut(BaseModel):
    id: str
    display_name: str
    created_at: datetime


class IndividualNewsUpdateRequest(BaseModel):
    headline: str = Field(min_length=5, max_length=240)
    secondary_headline: str = Field(min_length=5, max_length=280)
    department: str
    programme_format: str
    incident_description: str = Field(min_length=15)
    article: str = Field(min_length=40)
    anchor_1_script: str = Field(min_length=10)
    anchor_2_script: str = Field(min_length=10)
    reporter_script: str = Field(min_length=10)
    discussion_script: dict[str, Any]
    discussion_questions: list[str]
    ticker_text: str = Field(min_length=5, max_length=320)
    final_verdict: str = Field(min_length=5)
    approval_status: Optional[str] = None


class IndividualNewsAssignRequest(BaseModel):
    anchor_1_presenter_id: Optional[str] = None
    anchor_2_presenter_id: Optional[str] = None
    reporter_presenter_id: Optional[str] = None
    moderator_presenter_id: Optional[str] = None
    panelist_1_presenter_id: Optional[str] = None
    panelist_2_presenter_id: Optional[str] = None


class IndividualNewsOut(BaseModel):
    id: str
    news_code: str
    student_id: str
    student_name: str
    linked_story_id: Optional[str] = None
    linked_programme_id: Optional[str] = None
    published_broadcast_slug: Optional[str] = None
    headline: str
    secondary_headline: str
    department: str
    programme_format: str
    incident_description: str
    article: str
    anchor_1_script: str
    anchor_2_script: str
    reporter_script: str
    discussion_script: dict[str, Any]
    discussion_questions: list[str]
    ticker_text: str
    final_verdict: str
    approval_status: str
    production_status: str
    generation_variant: int
    assignments_summary: list[dict[str, Any]] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
