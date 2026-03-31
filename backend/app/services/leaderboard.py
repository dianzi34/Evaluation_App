"""Shared leaderboard computation for GET /leaderboard and GET /export/leaderboard."""

from __future__ import annotations

from typing import List, Literal

from sqlalchemy.orm import Session, joinedload

from app.models.evaluation import Evaluation
from app.models.event_setting import EventSetting
from app.models.poster import LeaderboardTrack, Poster
from app.models.user import User, JudgeType
from app.schemas.organizer import LeaderboardItem


def build_leaderboard_items(
    db: Session,
    track: Literal["research", "discovery_seeds"],
    category: str | None = None,
) -> List[LeaderboardItem]:
    """Same rules as GET /api/organizer/leaderboard: filter by track, min_* eligibility, sort."""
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
            weighted = ev.criteria1 * 0.3 + ev.criteria2 * 0.4 + ev.criteria3 * 0.3
            judge_type = ev.judge.judge_type
            if judge_type == JudgeType.EXTERNAL:
                external_scores.append(weighted)
            elif judge_type == JudgeType.STUDENT:
                student_scores.append(weighted)

        external_avg = sum(external_scores) / len(external_scores) if external_scores else 0.0
        student_avg = sum(student_scores) / len(student_scores) if student_scores else 0.0
        overall_score = external_avg * 0.6 + student_avg * 0.4

        eval_count = len(submitted_evals)
        is_eligible = len(external_scores) >= min_e and len(student_scores) >= min_s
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
                is_eligible=is_eligible,
                status=eval_status,
            )
        )

    items.sort(key=lambda x: (not x.is_eligible, -x.overall_score))
    for idx, item in enumerate(items, start=1):
        item.rank = idx

    return items
