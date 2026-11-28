from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.mixins import TimestampMixin, UUIDMixin


class StoryReaction(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "story_reactions"
    __table_args__ = (UniqueConstraint("story_id", "user_id", name="uq_story_user_reaction"),)

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    reaction_type: Mapped[str] = mapped_column(String(32), nullable=False)  # funny | shocking | relatable | iconic


class StoryBookmark(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "story_bookmarks"
    __table_args__ = (UniqueConstraint("story_id", "user_id", name="uq_story_user_bookmark"),)

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)


class StoryComment(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "story_comments"

    story_id: Mapped[str] = mapped_column(String(36), ForeignKey("news_stories.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    user = relationship("User")


class Poll(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "polls"

    question: Mapped[str] = mapped_column(String(260), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)

    options = relationship("PollOption", back_populates="poll", cascade="all, delete-orphan")


class PollOption(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "poll_options"

    poll_id: Mapped[str] = mapped_column(String(36), ForeignKey("polls.id", ondelete="CASCADE"), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(160), nullable=False)
    votes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    poll = relationship("Poll", back_populates="options")


class PollVote(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "poll_votes"
    __table_args__ = (UniqueConstraint("poll_id", "voter_key", name="uq_poll_voter"),)

    poll_id: Mapped[str] = mapped_column(String(36), ForeignKey("polls.id", ondelete="CASCADE"), nullable=False, index=True)
    option_id: Mapped[str] = mapped_column(String(36), ForeignKey("poll_options.id", ondelete="CASCADE"), nullable=False)
    voter_key: Mapped[str] = mapped_column(String(120), nullable=False)
