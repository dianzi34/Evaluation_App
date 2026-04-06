from datetime import datetime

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


class AssignmentPhaseResponse(BaseModel):
    """Live monitor: PRD assignment stage + when to trigger Phase 2."""

    assignment_phase: Literal[1, 2]
    phase2_triggered_at: datetime | None = None
    suggest_trigger_phase2: bool = False
    suggest_reason: str = ""
    checked_in_external: int = 0
    checked_in_student: int = 0
    confirmed_external: int = 0
    confirmed_student: int = 0
    rate_external: float = 0.0
    rate_student: float = 0.0
    arrival_threshold: float = 0.8


class LiveSessionResponse(BaseModel):
    """GET/POST live monitor clock: trigger time + fixed 3h window (stored as event_settings.start_time)."""

    started_at: datetime | None = None
    ends_at: datetime | None = None
    duration_seconds: int = 10800
    phase: Literal["idle", "running", "ended"]
    unchanged: bool = False
    """True when POST /live-session/start was a no-op because a running session already exists."""
