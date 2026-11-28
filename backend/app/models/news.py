from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.mixins import SoftDeleteMixin, TimestampMixin, UUIDMixin


class NewsCategory(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "news_categories"

    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    department_code: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    badge_color: Mapped[str] = mapped_column(String(20), default="#D71920", nullable=False)
    default_template: Mapped[str] = mapped_column(String(64), default="standard_bulletin", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    stories = relationship("NewsStory", back_populates="category")


class NewsStory(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "news_stories"

    author_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    category_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_categories.id", ondelete="RESTRICT"), nullable=False, index=True)
    assigned_editor_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)

    case_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    friend_display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    incident_description: Mapped[str] = mapped_column(Text, nullable=False)
    department: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    broadcast_format: Mapped[str] = mapped_column(String(64), nullable=False)
    incident_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    location_description: Mapped[str | None] = mapped_column(String(200), nullable=True)
    additional_context: Mapped[str | None] = mapped_column(Text, nullable=True)
    preferred_duration_sec: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    presenter_preferences: Mapped[str | None] = mapped_column(Text, nullable=True)
    department_metadata: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)

    workflow_stage: Mapped[str] = mapped_column(String(50), default="SUBMITTED", nullable=False, index=True)
    status_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_fiction_labeled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    published_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    published_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    author = relationship("User", back_populates="stories", foreign_keys=[author_id])
    published_by = relationship("User", foreign_keys=[published_by_id])
    category = relationship("NewsCategory", back_populates="stories")
    media_items = relationship("StoryMedia", back_populates="story", cascade="all, delete-orphan")
    scripts = relationship("NewsScript", back_populates="story", cascade="all, delete-orphan")
    programme = relationship("Programme", back_populates="story", uselist=False, cascade="all, delete-orphan")
    consent_record = relationship("ConsentRecord", back_populates="story", uselist=False, cascade="all, delete-orphan")
    editorial_comments = relationship("EditorialComment", back_populates="story", cascade="all, delete-orphan")
    breaking_package = relationship("BreakingNewsPackage", back_populates="story", uselist=False, cascade="all, delete-orphan")


class StoryMedia(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "story_media"

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    uploaded_by_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)

    media_type: Mapped[str] = mapped_column(String(20), nullable=False)  # image | video
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    duration_sec: Mapped[float | None] = mapped_column(nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    caption: Mapped[str | None] = mapped_column(String(255), nullable=True)

    story = relationship("NewsStory", back_populates="media_items")


class ConsentRecord(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "consent_records"

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), unique=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)

    media_permission_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    comedy_fiction_acknowledged: Mapped[bool] = mapped_column(Boolean, nullable=False)
    non_defamatory_confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    confirmed_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), nullable=False)

    story = relationship("NewsStory", back_populates="consent_record")
