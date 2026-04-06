from pydantic import BaseModel, field_validator
from datetime import datetime
from typing import Optional, Dict, Any

from app.models.poster import LeaderboardTrack


class EvaluationBase(BaseModel):
    criteria1: int  # 1-5 scale: Significance & Innovation
    criteria2: Optional[int] = None  # Execution & Rigor — required only for Research track posters
    criteria3: int  # 1-5 scale: Presentation & Collaboration
    criteria_details: Optional[Dict[str, Any]] = None  # Detailed notes/justifications
    comments: Optional[str] = None

    @field_validator("criteria1", "criteria3")
    @classmethod
    def _v_c13(cls, v: int) -> int:
        if not 1 <= v <= 5:
            raise ValueError("criteria must be between 1 and 5")
        return v

    @field_validator("criteria2")
    @classmethod
    def _v_c2(cls, v: Optional[int]) -> Optional[int]:
        if v is None:
            return None
        if not 1 <= v <= 5:
            raise ValueError("criteria must be between 1 and 5")
        return v


class EvaluationCreate(EvaluationBase):
    pass


class EvaluationUpdate(EvaluationBase):
    pass


class Evaluation(EvaluationBase):
    id: int
    poster_id: int
    judge_id: int
    submitted_at: Optional[datetime] = None
    submission_version: int = 0
    first_submitted_at: Optional[datetime] = None
    last_submitted_at: Optional[datetime] = None
    created_at: datetime
    # DB column is nullable and was only filled on UPDATE (not INSERT) before API fixes
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class EvaluationSubmitResponse(Evaluation):
    """POST /judge/evaluations/{id}/submit: same as Evaluation plus optional Phase2 gap task."""

    gap_assigned_poster_id: int | None = None


class EvaluationGetResponse(BaseModel):
    """GET /judge/evaluations/{poster_id}: evaluation row (if any) + poster award track (always)."""

    evaluation: Evaluation | None
    poster_leaderboard_track: LeaderboardTrack

