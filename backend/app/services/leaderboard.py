"""Shared leaderboard computation for GET /leaderboard and GET /export/leaderboard."""

from __future__ import annotations

from typing import List

from sqlalchemy.orm import Session, joinedload

from app.models.evaluation import Evaluation
from app.models.event_setting import EventSetting
from app.models.poster import LeaderboardTrack, Poster
from app.models.user import User
from app.schemas.organizer import JudgeScoreDetail, LeaderboardItem
from app.utils.judge_display import judge_display_id as _judge_display_id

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
    min_judges = int(es.min_external_per_poster) if es is not None else 2

    poster_query = db.query(Poster).filter(Poster.leaderboard_track == track_enum)
    if category is not None:
        poster_query = poster_query.filter(Poster.category == category)
    posters = poster_query.all()

    items: List[LeaderboardItem] = []
    for poster in posters:
        submitted_evals = (
            db.query(Evaluation)
            .filter(
                Evaluation.poster_id == poster.id,
                Evaluation.submitted_at.isnot(None),
            )
            .all()
        )

        scores: List[float] = []
        judge_scores: List[JudgeScoreDetail] = []

        judges_map: dict[int, User] = {}
        for ev in submitted_evals:
            if track == "research" and ev.criteria2 is None:
                continue
            ws = _per_judge_weighted_score(ev.criteria1, ev.criteria2, ev.criteria3, track)
            scores.append(ws)
            if ev.judge_id not in judges_map:
                u = db.query(User).filter(User.id == ev.judge_id).first()
                if u:
                    judges_map[ev.judge_id] = u
            label = _judge_display_id(judges_map[ev.judge_id]) if ev.judge_id in judges_map else f"J-{ev.judge_id}"
            judge_scores.append(JudgeScoreDetail(
                judge_label=label,
                criteria1=ev.criteria1,
                criteria2=ev.criteria2,
                criteria3=ev.criteria3,
                weighted_score=round(ws, 4),
            ))

        avg_score = sum(scores) / len(scores) if scores else 0.0

        items.append(
            LeaderboardItem(
                rank=0,
                poster_id=poster.id,
                title=poster.title,
                category=poster.category.value
                if hasattr(poster.category, "value")
                else str(poster.category),
                student_name=poster.student_name,
                overall_score=round(avg_score, 4),
                evaluation_count=len(submitted_evals),
                judge_scores=judge_scores,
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
