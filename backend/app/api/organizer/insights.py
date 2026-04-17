from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.poster import Poster
from app.models.user import User
from app.schemas.organizer import ProgressItem, LeaderboardItem
from app.services.leaderboard import assert_leaderboard_release_allowed, build_leaderboard_items
from app.services.bpc_leaderboard import BpcLeaderboardItem, build_bpc_leaderboard

router = APIRouter()


@router.get("/progress", response_model=List[ProgressItem])
def get_progress(
    category: str | None = Query(None, description="Filter by poster category"),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """评价进度监控：统计每张海报的分配数和已提交数，并标注 green/yellow/red 状态。"""
    poster_query = db.query(Poster)
    if category is not None:
        poster_query = poster_query.filter(Poster.category == category)
    posters = poster_query.all()

    result: List[ProgressItem] = []
    for poster in posters:
        assigned_count = (
            db.query(Assignment)
            .filter(Assignment.poster_id == poster.id)
            .count()
        )
        submitted_count = (
            db.query(Evaluation)
            .filter(
                Evaluation.poster_id == poster.id,
                Evaluation.submitted_at.isnot(None),
            )
            .count()
        )

        # Requirement: only two visual states (red/green).
        # Green only when ALL assigned judges have submitted; otherwise red.
        poster_status = "green" if submitted_count == assigned_count and assigned_count > 0 else "red"

        result.append(
            ProgressItem(
                poster_id=poster.id,
                poster_title=poster.title,
                category=poster.category.value if hasattr(poster.category, "value") else str(poster.category),
                assigned_judges=assigned_count,
                submitted_count=submitted_count,
                status=poster_status,
            )
        )
    return result


@router.get("/leaderboard", response_model=List[LeaderboardItem])
def get_leaderboard(
    track: Literal["research", "discovery_seeds"] = Query(
        ...,
        description="Award track: research (Type 1) or discovery_seeds (Discovery + Seeds)",
    ),
    category: str | None = Query(None, description="Filter by poster category"),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """排行榜：按 track 筛选；Research 与 Discovery+Seeds 单评委加权不同；总分均为 70% external + 30% student；仅按总分降序；资格与评委数见字段。"""
    try:
        assert_leaderboard_release_allowed(db)
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    return build_leaderboard_items(db, track, category)



@router.get("/bpc-leaderboard")
def get_bpc_leaderboard(
    category: str | None = Query(None, description="Filter by poster category"),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """BPC Award leaderboard: all posters, 4 criteria (0-3), 70% external + 30% student."""
    try:
        assert_leaderboard_release_allowed(db)
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    items = build_bpc_leaderboard(db, category)
    return [
        {
            "rank": item.rank,
            "poster_id": item.poster_id,
            "title": item.title,
            "category": item.category,
            "student_name": item.student_name,
            "overall_score": item.overall_score,
            "evaluation_count": item.evaluation_count,
            "judge_scores": [
                {
                    "judge_label": js.judge_label,
                    "criteria1": js.criteria1,
                    "criteria2": js.criteria2,
                    "criteria3": js.criteria3,
                    "criteria4": js.criteria4,
                    "weighted_score": js.weighted_score,
                }
                for js in item.judge_scores
            ],
        }
        for item in items
    ]
