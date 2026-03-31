from pydantic import BaseModel
from datetime import datetime


class PosterSummary(BaseModel):
    """Nested in assignment list response."""
    id: int
    title: str
    category: str
    student_name: str
    leaderboard_track: str = "research"

    class Config:
        from_attributes = True


class JudgeSummary(BaseModel):
    """Nested in assignment list response."""
    id: int
    name: str
    email: str
    judge_type: str | None = None

    class Config:
        from_attributes = True


class AssignmentWithDetails(BaseModel):
    """GET /assignments response item."""
    id: int
    poster_id: int
    judge_id: int
    slot_type: str
    is_confirmed: bool
    assignment_type: str | None
    poster: PosterSummary
    judge: JudgeSummary

    class Config:
        from_attributes = True


class AssignmentCreate(BaseModel):
    """POST /assignments (manual) request body."""
    poster_id: int
    judge_id: int


class AssignmentResponse(BaseModel):
    """Single assignment (e.g. POST /assignments response)."""
    id: int
    poster_id: int
    judge_id: int
    slot_type: str
    is_confirmed: bool
    assignment_type: str | None
    created_at: datetime | None = None

    class Config:
        from_attributes = True


class AssignmentStatsResponse(BaseModel):
    """GET /assignments/stats response."""
    total_posters: int
    total_judges: int
    external_judges: int
    student_judges: int
    assignments_made: int
    avg_judges_per_poster: float
    avg_posters_per_judge: float
