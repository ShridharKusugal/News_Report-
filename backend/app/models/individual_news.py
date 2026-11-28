from sqlalchemy import ForeignKey, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base
from app.models.mixins import TimestampMixin, UUIDMixin


class Student(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "students"

    display_name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)

    individual_news = relationship(
        "IndividualNews",
        back_populates="student",
        uselist=False,
        cascade="all, delete-orphan",
    )


class IndividualNews(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "individual_news"

    news_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    student_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("students.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    linked_story_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("news_stories.id", ondelete="SET NULL"), nullable=True, index=True
    )

    headline: Mapped[str] = mapped_column(String(240), unique=True, nullable=False)
    secondary_headline: Mapped[str] = mapped_column(String(280), nullable=False)
    department: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    programme_format: Mapped[str] = mapped_column(String(80), nullable=False)
    incident_description: Mapped[str] = mapped_column(Text, nullable=False)
    article: Mapped[str] = mapped_column(Text, nullable=False)

    anchor_1_script: Mapped[str] = mapped_column(Text, nullable=False)
    anchor_2_script: Mapped[str] = mapped_column(Text, nullable=False)
    reporter_script: Mapped[str] = mapped_column(Text, nullable=False)
    discussion_script: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    discussion_questions: Mapped[list] = mapped_column(JSON, default=list, nullable=False)

    ticker_text: Mapped[str] = mapped_column(String(320), nullable=False)
    final_verdict: Mapped[str] = mapped_column(Text, nullable=False)

    approval_status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False, index=True)
    production_status: Mapped[str] = mapped_column(String(40), default="not_started", nullable=False, index=True)
    generation_variant: Mapped[int] = mapped_column(default=0, nullable=False)

    student = relationship("Student", back_populates="individual_news")
    linked_story = relationship("NewsStory")
