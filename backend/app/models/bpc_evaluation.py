from sqlalchemy import Column, Integer, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class BpcEvaluation(Base):
    __tablename__ = "bpc_evaluations"

    id = Column(Integer, primary_key=True, index=True)
    poster_id = Column(Integer, ForeignKey("posters.id"), nullable=False)
    judge_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    # BPC criteria (0–3 scale)
    criteria1 = Column(Integer, nullable=False)  # Target Community & Barrier
    criteria2 = Column(Integer, nullable=False)  # Evidence of Impact
    criteria3 = Column(Integer, nullable=False)  # Community Involvement
    criteria4 = Column(Integer, nullable=False)  # Breadth of Underrepresentation

    submitted_at = Column(DateTime(timezone=True), nullable=True)  # null = draft
    submission_version = Column(Integer, nullable=False, default=0)
    first_submitted_at = Column(DateTime(timezone=True), nullable=True)
    last_submitted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    __table_args__ = (
        UniqueConstraint("poster_id", "judge_id", name="unique_bpc_poster_judge"),
    )

    poster = relationship("Poster")
    judge = relationship("User")
