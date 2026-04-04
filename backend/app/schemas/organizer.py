from pydantic import BaseModel
from typing import Literal


class ProgressItem(BaseModel):
    """GET /organizer/progress 单条返回项"""
    poster_id: int
    poster_title: str
    category: str
    assigned_judges: int
    submitted_count: int
    status: Literal["green", "yellow", "red"]

    class Config:
        from_attributes = True


class LeaderboardItem(BaseModel):
    """GET /organizer/leaderboard 单条返回项（按 track 筛选；资格来自 event_settings.min_*）"""
    rank: int
    poster_id: int
    title: str
    category: str
    student_name: str
    overall_score: float
    external_avg_score: float
    student_avg_score: float
    evaluation_count: int
    external_evaluation_count: int
    student_evaluation_count: int
    is_eligible: bool
    status: Literal["completed", "in_progress"]

    class Config:
        from_attributes = True


class JudgeUpdate(BaseModel):
    """PATCH /organizer/judges/{judge_id} 请求体（全部可选）"""
    name: str | None = None
    judge_type: Literal["external", "student"] | None = None
    is_active: bool | None = None
    is_available_for_event: bool | None = None
    password: str | None = None
    judge_role: str | None = None
    account_status: str | None = None


class EvaluationWindowResponse(BaseModel):
    """GET /organizer/settings/evaluation-window"""
    evaluation_open: bool


class EvaluationWindowUpdate(BaseModel):
    """PATCH /organizer/settings/evaluation-window"""
    evaluation_open: bool
