from pydantic import BaseModel
from datetime import datetime
from typing import Optional, Dict, Any


class EvaluationBase(BaseModel):
    criteria1: int  # 1-5 scale: Significance & Innovation
    criteria2: int  # 1-5 scale: Execution & Rigor
    criteria3: int  # 1-5 scale: Presentation & Collaboration
    criteria_details: Optional[Dict[str, Any]] = None  # Detailed notes/justifications
    comments: Optional[str] = None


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

