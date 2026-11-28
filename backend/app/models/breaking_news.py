from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.mixins import TimestampMixin, UUIDMixin


class AnchorVoiceLibraryItem(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "anchor_voice_library"

    title: Mapped[str] = mapped_column(String(160), nullable=False)
    language: Mapped[str] = mapped_column(String(24), default="kn-en", nullable=False, index=True)  # kn | en | hi | kn-en
    category: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    # welcome | breaking_intro | transition | headline_intro | special_intro | reporter_handover | discussion_intro | closing
    anchor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    uploaded_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    storage_key: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    approval_status: Mapped[str] = mapped_column(String(32), default="approved", nullable=False, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class BreakingNewsPackage(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "breaking_news_packages"

    story_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    preferred_language: Mapped[str] = mapped_column(String(24), default="kn-en", nullable=False)
    urgency_level: Mapped[str] = mapped_column(String(24), default="urgent", nullable=False)
    production_status: Mapped[str] = mapped_column(String(40), default="ANCHOR_RECORDING_PENDING", nullable=False, index=True)
    # SUBMITTED | AI_PACKAGE_READY | ANCHOR_RECORDING_PENDING | ANCHOR_RECORDING_COMPLETED | VIDEO_RENDERING | VIDEO_READY_FOR_REVIEW | PUBLISHED | REJECTED

    video_title: Mapped[str] = mapped_column(String(220), default="", nullable=False)
    short_intro: Mapped[str] = mapped_column(Text, default="", nullable=False)
    female_anchor_script: Mapped[str] = mapped_column(Text, default="", nullable=False)
    supporting_narration_segments: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    closing_announcement: Mapped[str] = mapped_column(Text, default="", nullable=False)
    suggested_media_sequence: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    suggested_duration_sec: Mapped[int] = mapped_column(Integer, default=45, nullable=False)

    anchor_name: Mapped[str] = mapped_column(String(120), default="Ananya Rao (Female Anchor)", nullable=False)
    presenter_name: Mapped[str] = mapped_column(String(120), default="Ananya Rao", server_default="Ananya Rao", nullable=False)
    reporter_name: Mapped[str] = mapped_column(
        String(120), default="Kavya Shetty", server_default="Kavya Shetty", nullable=False
    )
    lower_third_override: Mapped[str | None] = mapped_column(String(220), nullable=True)
    target_resolution: Mapped[str] = mapped_column(String(32), default="1920x1080", server_default="1920x1080", nullable=False)
    target_fps: Mapped[int] = mapped_column(Integer, default=30, server_default="30", nullable=False)
    anchor_user_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    intro_library_audio_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("anchor_voice_library.id", ondelete="SET NULL"), nullable=True
    )
    closing_library_audio_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("anchor_voice_library.id", ondelete="SET NULL"), nullable=True
    )

    story_audio_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    story_audio_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    story_audio_mime_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    story_audio_duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    story_audio_status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    # pending | submitted | approved | revision_requested
    story_audio_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    assembled_video_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    assembled_thumbnail_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    assembled_duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    assembled_resolution: Mapped[str | None] = mapped_column(String(32), nullable=True)
    render_progress_percent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    render_current_step: Mapped[str] = mapped_column(String(200), default="Female Anchor Voice Recording Pending.", nullable=False)
    render_error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    render_log: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    published_video_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    story = relationship("NewsStory", back_populates="breaking_package")
    intro_library_audio = relationship("AnchorVoiceLibraryItem", foreign_keys=[intro_library_audio_id])
    closing_library_audio = relationship("AnchorVoiceLibraryItem", foreign_keys=[closing_library_audio_id])
    voice_segments = relationship(
        "BreakingNewsVoiceSegment",
        back_populates="breaking_package",
        cascade="all, delete-orphan",
        order_by="BreakingNewsVoiceSegment.slot_order",
    )
    audio_tracks = relationship(
        "BreakingNewsAudioTrack",
        back_populates="breaking_package",
        cascade="all, delete-orphan",
        order_by="BreakingNewsAudioTrack.created_at",
    )


class BreakingNewsVoiceSegment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "breaking_news_voice_segments"

    breaking_package_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("breaking_news_packages.id", ondelete="CASCADE"), nullable=False, index=True
    )
    story_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    segment_key: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    # anchor_intro | breaking_incident | field_reporter | platform_intro | final_voiceover
    slot_order: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    time_window_label: Mapped[str] = mapped_column(String(64), nullable=False)
    expected_duration_sec: Mapped[float] = mapped_column(Float, default=6.0, nullable=False)

    voice_role: Mapped[str] = mapped_column(String(80), default="Main Female Anchor", nullable=False)
    presenter_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    presenter_name: Mapped[str] = mapped_column(String(120), default="Ananya Rao", nullable=False)

    script_kn: Mapped[str] = mapped_column(Text, default="", nullable=False)
    script_en: Mapped[str] = mapped_column(Text, default="", nullable=False)
    script_hi: Mapped[str] = mapped_column(Text, default="", nullable=False)
    script_mixed: Mapped[str] = mapped_column(Text, default="", nullable=False)
    active_language: Mapped[str] = mapped_column(String(24), default="kn-en", nullable=False)

    source_mode: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    # pending | mic_recording | uploaded_file
    recorded_audio_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    uploaded_audio_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    active_audio_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    active_audio_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    active_audio_mime_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    raw_duration_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    trim_start_sec: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    trim_end_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    volume_gain: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    sync_offset_sec: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    footage_storage_key: Mapped[str | None] = mapped_column(String(512), nullable=True)
    footage_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    footage_mime_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    footage_media_type: Mapped[str | None] = mapped_column(String(24), nullable=True)

    recording_status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False, index=True)
    # pending | in_progress | completed
    updated_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    breaking_package = relationship("BreakingNewsPackage", back_populates="voice_segments")


class BreakingNewsAudioTrack(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "breaking_news_audio_tracks"

    breaking_package_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("breaking_news_packages.id", ondelete="CASCADE"), nullable=False, index=True
    )
    story_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    track_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    # breaking_alert | intro_music | dramatic_bgm | transition_sfx | funny_sfx | closing_music
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    source_kind: Mapped[str] = mapped_column(String(40), default="uploaded", nullable=False)

    storage_key: Mapped[str] = mapped_column(String(512), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duration_sec: Mapped[float] = mapped_column(Float, default=4.0, nullable=False)

    volume: Mapped[float] = mapped_column(Float, default=0.18, nullable=False)
    start_time_sec: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    end_time_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    fade_in_sec: Mapped[float] = mapped_column(Float, default=0.35, nullable=False)
    fade_out_sec: Mapped[float] = mapped_column(Float, default=0.6, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    uploaded_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    breaking_package = relationship("BreakingNewsPackage", back_populates="audio_tracks")
