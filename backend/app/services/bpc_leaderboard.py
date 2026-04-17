"""BPC Award leaderboard computation.

Scoring: per-judge = avg(C1, C2, C3, C4) (simple avg, 0-3 scale)
Overall: avg of all submitted judge scores (100% weight, no pool split).
All posters participate regardless of leaderboard_track.
"""

from __future__ import annotations

from typing import List

from sqlalchemy.orm import Session

from app.models.bpc_evaluation import BpcEvaluation
from app.models.event_setting import EventSetting
from app.models.poster import Poster
from app.models.user import User
from app.utils.judge_display import judge_display_id as _judge_display_id


class BpcJudgeScoreDetail:
    def __init__(self, judge_label: str, criteria1: int, criteria2: int, criteria3: int, criteria4: int, weighted_score: float):
        self.judge_label = judge_label
        self.criteria1 = criteria1
        self.criteria2 = criteria2
        self.criteria3 = criteria3
        self.criteria4 = criteria4
        self.weighted_score = weighted_score


class BpcLeaderboardItem:
    def __init__(
        self,
        rank: int,
        poster_id: int,
        title: str,
        category: str,
        student_name: str,
        overall_score: float,
        evaluation_count: int,
        judge_scores: list,
    ):
        self.rank = rank
        self.poster_id = poster_id
        self.title = title
        self.category = category
        self.student_name = student_name
        self.overall_score = overall_score
        self.evaluation_count = evaluation_count
        self.judge_scores = judge_scores


def _per_judge_score(ev: BpcEvaluation) -> float:
    return (ev.criteria1 + ev.criteria2 + ev.criteria3 + ev.criteria4) / 4.0


def build_bpc_leaderboard(db: Session, category: str | None = None) -> List[BpcLeaderboardItem]:
    es = db.query(EventSetting).filter(EventSetting.id == 1).first()
    min_judges = int(es.min_external_per_poster) if es is not None else 2

    poster_query = db.query(Poster)
    if category is not None:
        poster_query = poster_query.filter(Poster.category == category)
    posters = poster_query.all()

    items: List[BpcLeaderboardItem] = []
    for poster in posters:
        submitted_evals = (
            db.query(BpcEvaluation)
            .filter(
                BpcEvaluation.poster_id == poster.id,
                BpcEvaluation.submitted_at.isnot(None),
            )
            .all()
        )

        scores = []
        judge_scores = []
        judges_map: dict[int, User] = {}
        for ev in submitted_evals:
            ws = _per_judge_score(ev)
            scores.append(ws)
            if ev.judge_id not in judges_map:
                u = db.query(User).filter(User.id == ev.judge_id).first()
                if u:
                    judges_map[ev.judge_id] = u
            label = _judge_display_id(judges_map[ev.judge_id]) if ev.judge_id in judges_map else f"J-{ev.judge_id}"
            judge_scores.append(BpcJudgeScoreDetail(
                judge_label=label,
                criteria1=ev.criteria1,
                criteria2=ev.criteria2,
                criteria3=ev.criteria3,
                criteria4=ev.criteria4,
                weighted_score=round(ws, 4),
            ))

        avg_score = sum(scores) / len(scores) if scores else 0.0

        items.append(
            BpcLeaderboardItem(
                rank=0,
                poster_id=poster.id,
                title=poster.title,
                category=poster.category.value if hasattr(poster.category, "value") else str(poster.category),
                student_name=poster.student_name,
                overall_score=round(avg_score, 4),
                evaluation_count=len(submitted_evals),
                judge_scores=judge_scores,
            )
        )

    items.sort(key=lambda x: -x.overall_score)
    for i, item in enumerate(items):
        if i == 0:
            item.rank = 1
        elif item.overall_score == items[i - 1].overall_score:
            item.rank = items[i - 1].rank
        else:
            item.rank = items[i - 1].rank + 1

    return items
