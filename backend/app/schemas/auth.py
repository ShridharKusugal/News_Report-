from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    username: str = Field(min_length=3, max_length=40, pattern=r"^[a-zA-Z0-9_.-]+$")
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    apply_as_presenter: bool = False
    presenter_primary_role: Optional[str] = None
    presenter_bio: Optional[str] = None


class LoginRequest(BaseModel):
    email_or_username: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class PresenterProfileOut(BaseModel):
    id: str
    user_id: str
    display_name: str
    profile_photo_url: Optional[str] = None
    primary_role: str
    roles_supported: list[str]
    bio: str
    experience_notes: str
    is_available: bool
    approval_status: str
    total_recordings_count: int


class UserOut(BaseModel):
    id: str
    email: str
    username: str
    full_name: str
    is_active: bool
    roles: list[str]
    presenter_profile: Optional[PresenterProfileOut] = None
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut
