from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.mixins import TimestampMixin, UUIDMixin


class NewsScript(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "news_scripts"

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approved_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    ai_provider: Mapped[str] = mapped_column(String(64), default="editorial_assistant", nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False, index=True)  # draft | under_review | approved
    current_version_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    headline: Mapped[str] = mapped_column(String(220), nullable=False)
    secondary_headline: Mapped[str] = mapped_column(String(260), nullable=False)
    category_label: Mapped[str] = mapped_column(String(80), nullable=False)
    story_summary: Mapped[str] = mapped_column(Text, nullable=False)
    full_article: Mapped[str] = mapped_column(Text, default="", nullable=False)
    anchor_1_dialogue: Mapped[str] = mapped_column(Text, nullable=False)
    anchor_2_dialogue: Mapped[str] = mapped_column(Text, nullable=False)
    reporter_dialogue: Mapped[str] = mapped_column(Text, nullable=False)
    newsroom_discussion: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    interview_questions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    panelist_talking_points: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    closing_statement: Mapped[str] = mapped_column(Text, nullable=False)
    lower_third_captions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    broadcast_graphics_text: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    breaking_ticker: Mapped[str] = mapped_column(String(300), nullable=False)
    video_segment_descriptions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    suggested_programme_sequence: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    fact_vs_comedy_note: Mapped[str] = mapped_column(Text, default="", nullable=False)
    approved_at: Mapped[DateTime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    story = relationship("NewsStory", back_populates="scripts")
    versions = relationship("ScriptVersion", back_populates="script", cascade="all, delete-orphan", order_by="ScriptVersion.version_number.desc()")


class ScriptVersion(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "script_versions"

    script_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_scripts.id", ondelete="CASCADE"), nullable=False, index=True)
    edited_by_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    change_summary: Mapped[str] = mapped_column(String(255), default="Script snapshot", nullable=False)
    snapshot_json: Mapped[dict] = mapped_column(JSON, nullable=False)

    script = relationship("NewsScript", back_populates="versions")


class EditorialComment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "editorial_comments"

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    target_type: Mapped[str] = mapped_column(String(40), default="story", nullable=False)  # story | script | segment | recording
    target_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_internal: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    story = relationship("NewsStory", back_populates="editorial_comments")


class DiscussionSession(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "discussion_sessions"

    programme_id: Mapped[str] = mapped_column(String(36), ForeignKey("programmes.id", ondelete="CASCADE"), unique=True, nullable=False)
    topic: Mapped[str] = mapped_column(String(240), nullable=False)
    recording_mode: Mapped[str] = mapped_column(String(32), default="individual", nullable=False)  # individual | group
    shared_recording_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("recordings.id", ondelete="SET NULL"), nullable=True)
    moderator_instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)

    programme = relationship("Programme", back_populates="discussion_session")
    participants = relationship("DiscussionParticipant", back_populates="session", cascade="all, delete-orphan", order_by="DiscussionParticipant.speaking_order")


class DiscussionParticipant(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "discussion_participants"

    session_id: Mapped[str] = mapped_column(String(36), ForeignKey("discussion_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    presenter_id: Mapped[str] = mapped_column(String(36), ForeignKey("presenter_profiles.id", ondelete="RESTRICT"), nullable=False)
    assignment_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("presenter_assignments.id", ondelete="SET NULL"), nullable=True)

    panel_role: Mapped[str] = mapped_column(String(60), nullable=False)  # Moderator | Panelist 1 | Panelist 2 | Reporter
    speaking_order: Mapped[int] = mapped_column(Integer, nullable=False)
    dialogue_prompt: Mapped[str] = mapped_column(Text, nullable=False)
    questions_to_answer: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    recording_instructions: Mapped[str] = mapped_column(Text, default="", nullable=False)

    session = relationship("DiscussionSession", back_populates="participants")
