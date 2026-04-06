"""Pydantic bodies used by organizer sub-routers."""

from datetime import datetime
from typing import List

from pydantic import BaseModel, Field

from app.schemas.user import User as UserSchema


class JudgesUploadResponse(BaseModel):
    imported: int
    errors: List[dict]
    judges: List[UserSchema]

    class Config:
        from_attributes = True


class ActivitySettingsPatch(BaseModel):
    start_time: datetime | None = None
    total_posters: int | None = None
    confirmed_external: int | None = None
    confirmed_student: int | None = None
    target_external_per_poster: int | None = None
    target_student_per_poster: int | None = None
    arrival_buffer: float | None = None
    arrival_threshold: float | None = None
    min_external_per_poster: int | None = None
    min_student_per_poster: int | None = None


class DegradePostersBody(BaseModel):
    external_slots: int = Field(..., ge=2, le=3)


class JudgeLeaveBody(BaseModel):
    """Organizer-only: simulate judge leaving mid-event."""

    deactivate_account: bool = False
    """When True, also set is_active=False and is_available_for_event=False (debug / forced dropout)."""
