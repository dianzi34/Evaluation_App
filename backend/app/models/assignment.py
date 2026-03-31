from sqlalchemy import Column, Integer, DateTime, ForeignKey, Boolean, String, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True, index=True)
    poster_id = Column(Integer, ForeignKey("posters.id"), nullable=False)
    judge_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    slot_type = Column(String(20), nullable=False)  # external | student (must match judge pool)
    is_confirmed = Column(Boolean, default=False)
    assignment_type = Column(String, nullable=True)  # 'auto' or 'manual' - to track how it was assigned
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Unique constraint: prevent duplicate assignments
    __table_args__ = (
        UniqueConstraint('poster_id', 'judge_id', name='unique_poster_judge_assignment'),
    )

    # Relationships
    poster = relationship("Poster", back_populates="assignments")
    judge = relationship("User", back_populates="assignments")


class AssignmentHistory(Base):
    """Track assignment changes for audit purposes"""
    __tablename__ = "assignment_history"

    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=False)
    poster_id = Column(Integer, ForeignKey("posters.id"), nullable=False)
    judge_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String, nullable=False)  # 'created', 'deleted', 'confirmed', 'unconfirmed'
    assignment_type = Column(String, nullable=True)  # 'auto' or 'manual'
    changed_by = Column(Integer, ForeignKey("users.id"), nullable=True)  # organizer who made the change
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    assignment = relationship("Assignment")
    poster = relationship("Poster")
    judge = relationship("User", foreign_keys=[judge_id])
    changed_by_user = relationship("User", foreign_keys=[changed_by])

