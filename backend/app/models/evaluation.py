from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class Evaluation(Base):
    __tablename__ = "evaluations"

    id = Column(Integer, primary_key=True, index=True)
    poster_id = Column(Integer, ForeignKey("posters.id"), nullable=False)
    judge_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Main criteria scores (1-5 scale)
    criteria1 = Column(Integer, nullable=False)  # Significance & Innovation
    # Nullable for Discovery+Seeds track (that award does not score Execution); Research always has a value.
    criteria2 = Column(Integer, nullable=True)  # Execution & Rigor
    criteria3 = Column(Integer, nullable=False)  # Presentation & Collaboration
    
    # Detailed criteria notes/justifications (stored as JSON)
    # Structure: {"criteria1": {"notes": "...", "sub_scores": {...}}, ...}
    criteria_details = Column(JSON, nullable=True)
    
    comments = Column(String, nullable=True)
    submitted_at = Column(DateTime(timezone=True), nullable=True)  # null = draft; kept in sync with last_submitted_at
    submission_version = Column(Integer, nullable=False, default=0)  # 0=draft; 1=first submit; +1 per resubmit
    first_submitted_at = Column(DateTime(timezone=True), nullable=True)
    last_submitted_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Unique constraint: one judge can only evaluate a poster once
    __table_args__ = (
        UniqueConstraint('poster_id', 'judge_id', name='unique_poster_judge_evaluation'),
    )

    # Relationships
    poster = relationship("Poster", back_populates="evaluations")
    judge = relationship("User", back_populates="evaluations")

