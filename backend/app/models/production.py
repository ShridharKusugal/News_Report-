from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.mixins import SoftDeleteMixin, TimestampMixin, UUIDMixin


class Programme(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "programmes"

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), unique=True, nullable=False)
    lead_editor_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    title: Mapped[str] = mapped_column(String(220), nullable=False)
    template_code: Mapped[str] = mapped_column(String(64), default="standard_bulletin", nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="planning", nullable=False, index=True)
    ticker_text: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    background_music_level: Mapped[float] = mapped_column(Float, default=0.12, nullable=False)
    target_resolution: Mapped[str] = mapped_column(String(20), default="1280x720", nullable=False)
    is_broadcast_approved: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    approved_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    story = relationship("NewsStory", back_populates="programme")
    segments = relationship("ProgrammeSegment", back_populates="programme", cascade="all, delete-orphan", order_by="ProgrammeSegment.sequence_order")
    assignments = relationship("PresenterAssignment", back_populates="programme", cascade="all, delete-orphan")
    render_jobs = relationship("RenderJob", back_populates="programme", cascade="all, delete-orphan", order_by="RenderJob.created_at.desc()")
    final_broadcast = relationship("FinalBroadcast", back_populates="programme", uselist=False, cascade="all, delete-orphan")
    discussion_session = relationship("DiscussionSession", back_populates="programme", uselist=False, cascade="all, delete-orphan")


class ProgrammeSegment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "programme_segments"

    programme_id: Mapped[str] = mapped_column(String(36), ForeignKey("programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    segment_type: Mapped[str] = mapped_column(String(50), nullable=False)
    # channel_opening | anchor_intro | breaking_report | field_report | media_insert | discussion_panel | anchor_closing | channel_closing
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    sequence_order: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    layout_mode: Mapped[str] = mapped_column(String(40), default="presenter_full", nullable=False)
    # presenter_full | pip_media | fullscreen_media | split_panel | graphic_card
    lower_third_title: Mapped[str] = mapped_column(String(140), default="", nullable=False)
    lower_third_subtitle: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    script_excerpt: Mapped[str] = mapped_column(Text, default="", nullable=False)
    media_asset_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("story_media.id", ondelete="SET NULL"), nullable=True)
    is_mandatory: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_omitted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    omission_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)

    programme = relationship("Programme", back_populates="segments")
    assignment = relationship("PresenterAssignment", back_populates="segment", uselist=False)


class PresenterAssignment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "presenter_assignments"

    programme_id: Mapped[str] = mapped_column(String(36), ForeignKey("programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    segment_id: Mapped[str] = mapped_column(String(36), ForeignKey("programme_segments.id", ondelete="CASCADE"), nullable=False, index=True)
    presenter_id: Mapped[str] = mapped_column(String(36), ForeignKey("presenter_profiles.id", ondelete="RESTRICT"), nullable=False, index=True)
    assigned_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    role_name: Mapped[str] = mapped_column(String(80), nullable=False)
    recording_instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)
    script_text: Mapped[str] = mapped_column(Text, nullable=False)
    expected_duration_sec: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    deadline_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(40), default="assigned", nullable=False, index=True)
    # not_assigned | assigned | in_progress | submitted | under_review | revision_requested | approved | rejected | included_in_final_broadcast
    is_locked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    programme = relationship("Programme", back_populates="assignments")
    segment = relationship("ProgrammeSegment", back_populates="assignment")
    presenter = relationship("PresenterProfile", back_populates="assignments")
    recordings = relationship("Recording", back_populates="assignment", cascade="all, delete-orphan", order_by="Recording.version_number.desc()")


class Recording(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "recordings"

    assignment_id: Mapped[str] = mapped_column(String(36), ForeignKey("presenter_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    presenter_id: Mapped[str] = mapped_column(String(36), ForeignKey("presenter_profiles.id", ondelete="RESTRICT"), nullable=False, index=True)

    version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    source_mode: Mapped[str] = mapped_column(String(32), default="browser_camera", nullable=False)  # browser_camera | prerecorded_upload | group_upload
    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fps: Mapped[float | None] = mapped_column(Float, nullable=True)
    status: Mapped[str] = mapped_column(String(40), default="submitted", nullable=False, index=True)
    is_selected_for_broadcast: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_locked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    assignment = relationship("PresenterAssignment", back_populates="recordings")
    presenter = relationship("PresenterProfile", back_populates="recordings")
    reviews = relationship("RecordingReview", back_populates="recording", cascade="all, delete-orphan", order_by="RecordingReview.created_at.desc()")


class RecordingReview(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "recording_reviews"

    recording_id: Mapped[str] = mapped_column(String(36), ForeignKey("recordings.id", ondelete="CASCADE"), nullable=False, index=True)
    reviewer_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)

    decision: Mapped[str] = mapped_column(String(40), nullable=False)  # approved | revision_requested | rejected | reopened
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)

    recording = relationship("Recording", back_populates="reviews")


class RenderJob(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "render_jobs"

    programme_id: Mapped[str] = mapped_column(String(36), ForeignKey("programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    triggered_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    render_profile: Mapped[str] = mapped_column(String(32), default="preview", nullable=False)  # preview | broadcast_1080p
    status: Mapped[str] = mapped_column(String(32), default="queued", nullable=False, index=True)  # queued | processing | completed | failed
    progress_percent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_step: Mapped[str] = mapped_column(String(160), default="Waiting in render queue", nullable=False)
    celery_task_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    output_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    thumbnail_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    output_duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    output_resolution: Mapped[str | None] = mapped_column(String(32), nullable=True)
    render_log: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    started_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    programme = relationship("Programme", back_populates="render_jobs")


class FinalBroadcast(Base, UUIDMixin, TimestampMixin, SoftDeleteMixin):
    __tablename__ = "final_broadcasts"

    programme_id: Mapped[str] = mapped_column(String(36), ForeignKey("programmes.id", ondelete="CASCADE"), unique=True, nullable=False)
    render_job_id: Mapped[str] = mapped_column(String(36), ForeignKey("render_jobs.id", ondelete="RESTRICT"), nullable=False)
    published_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    slug: Mapped[str] = mapped_column(String(180), unique=True, nullable=False, index=True)
    headline: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category_slug: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    category_name: Mapped[str] = mapped_column(String(100), nullable=False)
    video_storage_key: Mapped[str] = mapped_column(String(512), nullable=False)
    thumbnail_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    duration_sec: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    presenter_credits: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    fiction_disclaimer: Mapped[str] = mapped_column(
        String(300),
        default="FICTIONAL COMEDY BROADCAST — Produced by FNN 24x7 with consenting human presenters. Not real news.",
        nullable=False,
    )
    allow_download: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    download_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    published_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    programme = relationship("Programme", back_populates="final_broadcast")
