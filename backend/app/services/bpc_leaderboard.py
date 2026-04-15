"""BPC Award leaderboard computation.

Scoring: per-judge = avg(C1, C2, C3, C4) / 3 * 3  (simple avg, already 0-3 scale)
Overall: external_avg * 70% + student_avg * 30%.
All posters participate regardless of leaderboard_track.
"""

from __future__ import annotations

from typing import List

from sqlalchemy.orm import Session

from app.models.bpc_evaluation import BpcEvaluation
from app.models.event_setting import EventSetting
from app.models.poster import Poster
from app.models.user import JudgeType, User
from app.schemas.bpc_evaluation import BpcEvaluation as BpcEvaluationSchema

_EXT_WEIGHT = 0.7
_STU_WEIGHT = 0.3


class BpcLeaderboardItem:
    def __init__(
        self,
        rank: int,
        poster_id: int,
        title: str,
        category: str,
        student_name: str,
        overall_score: float,
        external_avg_score: float,
        student_avg_score: float,
        evaluation_count: int,
        external_evaluation_count: int,
        student_evaluation_count: int,
        is_eligible: bool,
    ):
        self.rank = rank
        self.poster_id = poster_id
        self.title = title
        self.category = category
        self.student_name = student_name
        self.overall_score = overall_score
        self.external_avg_score = external_avg_score
        self.student_avg_score = student_avg_score
        self.evaluation_count = evaluation_count
        self.external_evaluation_count = external_evaluation_count
        self.student_evaluation_count = student_evaluation_count
        self.is_eligible = is_eligible


def _per_judge_score(ev: BpcEvaluation) -> float:
    return (ev.criteria1 + ev.criteria2 + ev.criteria3 + ev.criteria4) / 4.0


def build_bpc_leaderboard(db: Session, category: str | None = None) -> List[BpcLeaderboardItem]:
    es = db.query(EventSetting).filter(EventSetting.id == 1).first()
    min_e = int(es.min_external_per_poster) if es is not None else 2
    min_s = int(es.min_student_per_poster) if es is not None else 2

    poster_query = db.query(Poster)
    if category is not None:
        poster_query = poster_query.filter(Poster.category == category)
    posters = poster_query.all()

    # Pre-load all judges to avoid N+1 queries
    all_judges: dict[int, User] = {j.id: j for j in db.query(User).filter(User.judge_type.isnot(None)).all()}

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

        external_scores: List[float] = []
        student_scores: List[float] = []

        for ev in submitted_evals:
            score = _per_judge_score(ev)
            judge = all_judges.get(ev.judge_id)
            if judge and judge.judge_type == JudgeType.EXTERNAL:
                external_scores.append(score)
            elif judge and judge.judge_type == JudgeType.STUDENT:
                student_scores.append(score)

        external_avg = sum(external_scores) / len(external_scores) if external_scores else 0.0
        student_avg = sum(student_scores) / len(student_scores) if student_scores else 0.0
        overall = external_avg * _EXT_WEIGHT + student_avg * _STU_WEIGHT

        is_eligible = len(external_scores) >= min_e and len(student_scores) >= min_s

        items.append(
            BpcLeaderboardItem(
                rank=0,
                poster_id=poster.id,
                title=poster.title,
                category=poster.category.value if hasattr(poster.category, "value") else str(poster.category),
                student_name=poster.student_name,
                overall_score=round(overall, 4),
                external_avg_score=round(external_avg, 4),
                student_avg_score=round(student_avg, 4),
                evaluation_count=len(submitted_evals),
                external_evaluation_count=len(external_scores),
                student_evaluation_count=len(student_scores),
                is_eligible=is_eligible,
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
