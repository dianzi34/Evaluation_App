"""Shared leaderboard computation for GET /leaderboard and GET /export/leaderboard."""

from __future__ import annotations

from typing import List, Literal

from sqlalchemy.orm import Session, joinedload

from app.models.evaluation import Evaluation
from app.models.event_setting import EventSetting
from app.models.poster import LeaderboardTrack, Poster
from app.models.user import User, JudgeType
from app.schemas.organizer import LeaderboardItem

# Shown to organizers when GET /leaderboard is blocked (scoring still open).
LEADERBOARD_LOCKED_MESSAGE = (
    "The official leaderboard is available after the scoring window is closed, "
    "when judging is finished for final review."
)


def assert_leaderboard_release_allowed(db: Session) -> None:
    """Raise ValueError if the scoring window is still open (leaderboard not finalized)."""
    es = db.query(EventSetting).filter(EventSetting.id == 1).first()
    if es is None or es.evaluation_open:
        raise ValueError(LEADERBOARD_LOCKED_MESSAGE)

# Poster total: both award tracks use 70% external pool + 30% student pool.
_EXT_POOL_WEIGHT = 0.7
_STU_POOL_WEIGHT = 0.3


def _per_judge_weighted_score(
    c1: int,
    c2: int | None,
    c3: int,
    track: Literal["research", "discovery_seeds"],
) -> float:
    """Research: 30% C1 + 40% C2 + 30% C3 (C2 required). Discovery+Seeds: 50% C1 + 50% C3 only."""
    if track == "research":
        if c2 is None:
            raise ValueError("criteria2 required for Research leaderboard row")
        return c1 * 0.3 + c2 * 0.4 + c3 * 0.3
    return c1 * 0.5 + c3 * 0.5


def build_leaderboard_items(
    db: Session,
    track: Literal["research", "discovery_seeds"],
    category: str | None = None,
) -> List[LeaderboardItem]:
    """Filter by track; min_* eligibility flags only; sort by overall_score descending only."""
    track_enum = LeaderboardTrack(track)

    es = db.query(EventSetting).filter(EventSetting.id == 1).first()
    min_e = int(es.min_external_per_poster) if es is not None else 2
    min_s = int(es.min_student_per_poster) if es is not None else 2

    poster_query = db.query(Poster).filter(Poster.leaderboard_track == track_enum)
    if category is not None:
        poster_query = poster_query.filter(Poster.category == category)
    posters = poster_query.all()

    items: List[LeaderboardItem] = []
    for poster in posters:
        submitted_evals = (
            db.query(Evaluation)
            .join(User, Evaluation.judge_id == User.id)
            .filter(
                Evaluation.poster_id == poster.id,
                Evaluation.submitted_at.isnot(None),
            )
            .options(joinedload(Evaluation.judge))
            .all()
        )

        external_scores: List[float] = []
        student_scores: List[float] = []

        for ev in submitted_evals:
            if track == "research" and ev.criteria2 is None:
                continue
            weighted = _per_judge_weighted_score(
                ev.criteria1, ev.criteria2, ev.criteria3, track
            )
            judge_type = ev.judge.judge_type
            if judge_type == JudgeType.EXTERNAL:
                external_scores.append(weighted)
            elif judge_type == JudgeType.STUDENT:
                student_scores.append(weighted)

        external_avg = sum(external_scores) / len(external_scores) if external_scores else 0.0
        student_avg = sum(student_scores) / len(student_scores) if student_scores else 0.0
        overall_score = (
            external_avg * _EXT_POOL_WEIGHT + student_avg * _STU_POOL_WEIGHT
        )

        eval_count = len(submitted_evals)
        external_eval_count = len(external_scores)
        student_eval_count = len(student_scores)
        is_eligible = external_eval_count >= min_e and student_eval_count >= min_s
        eval_status: Literal["completed", "in_progress"] = (
            "completed" if is_eligible else "in_progress"
        )

        items.append(
            LeaderboardItem(
                rank=0,
                poster_id=poster.id,
                title=poster.title,
                category=poster.category.value
                if hasattr(poster.category, "value")
                else str(poster.category),
                student_name=poster.student_name,
                overall_score=round(overall_score, 4),
                external_avg_score=round(external_avg, 4),
                student_avg_score=round(student_avg, 4),
                evaluation_count=eval_count,
                external_evaluation_count=external_eval_count,
                student_evaluation_count=student_eval_count,
                is_eligible=is_eligible,
                status=eval_status,
            )
        )

    items.sort(key=lambda x: -x.overall_score)
    # Dense ranking: ties share a rank; next distinct score is previous rank + 1 (e.g. 1, 1, 2, 3).
    for i, item in enumerate(items):
        if i == 0:
            item.rank = 1
        elif item.overall_score == items[i - 1].overall_score:
            item.rank = items[i - 1].rank
        else:
            item.rank = items[i - 1].rank + 1

    return items
