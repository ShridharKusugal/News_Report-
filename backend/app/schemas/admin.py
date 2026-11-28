from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class AdminUserRolesUpdate(BaseModel):
    roles: list[str]
    is_active: bool = True


class PresenterApprovalUpdate(BaseModel):
    approval_status: str = Field(pattern="^(approved|pending|suspended)$")
    is_available: bool = True


class CategoryCreateOrUpdate(BaseModel):
    slug: str = Field(min_length=2, max_length=64, pattern=r"^[a-z0-9_-]+$")
    name: str = Field(min_length=2, max_length=100)
    department_code: str
    description: str = ""
    badge_color: str = "#D71920"
    default_template: str = "standard_bulletin"
    is_active: bool = True


class ModerationReportCreate(BaseModel):
    target_type: str = Field(pattern="^(story|broadcast|media)$")
    target_id: str
    reason: str = Field(min_length=3, max_length=120)
    details: str = ""
    is_takedown_request: bool = False


class ModerationResolutionRequest(BaseModel):
    status: str = Field(pattern="^(resolved|dismissed)$")
    resolution_notes: str = ""
    remove_target: bool = False


class SystemSettingUpdate(BaseModel):
    value: dict[str, Any]
    description: Optional[str] = None


class NotificationOut(BaseModel):
    id: str
    event_type: str
    title: str
    message: str
    link_url: Optional[str] = None
    is_read: bool
    created_at: datetime
