from pydantic import BaseModel, field_validator
from datetime import datetime
from typing import Optional


class BpcEvaluationCreate(BaseModel):
    criteria1: int
    criteria2: int
    criteria3: int
    criteria4: int

    @field_validator("criteria1", "criteria2", "criteria3", "criteria4")
    @classmethod
    def _v_range(cls, v: int) -> int:
        if not 0 <= v <= 3:
            raise ValueError("BPC criteria must be between 0 and 3")
        return v


class BpcEvaluation(BaseModel):
    id: int
    poster_id: int
    judge_id: int
    criteria1: int
    criteria2: int
    criteria3: int
    criteria4: int
    submitted_at: Optional[datetime] = None
    submission_version: int = 0
    first_submitted_at: Optional[datetime] = None
    last_submitted_at: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class BpcEvaluationGetResponse(BaseModel):
    evaluation: Optional[BpcEvaluation] = None
