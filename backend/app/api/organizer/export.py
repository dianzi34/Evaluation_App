import csv
import io
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session, joinedload

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.models.evaluation import Evaluation
from app.models.user import User
from app.services.leaderboard import assert_leaderboard_release_allowed, build_leaderboard_items

router = APIRouter()


@router.get("/export/evaluations")
def export_evaluations_csv(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """CSV export of all evaluations (submitted and drafts with rows)."""
    rows = (
        db.query(Evaluation)
        .options(joinedload(Evaluation.poster), joinedload(Evaluation.judge))
        .order_by(Evaluation.poster_id.asc(), Evaluation.judge_id.asc())
        .all()
    )
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(
        [
            "poster_id",
            "poster_title",
            "judge_id",
            "judge_email",
            "judge_type",
            "criteria1",
            "criteria2",
            "criteria3",
            "comments",
            "submitted_at",
            "submission_version",
            "first_submitted_at",
            "last_submitted_at",
        ]
    )
    for ev in rows:
        p = ev.poster
        j = ev.judge
        w.writerow(
            [
                ev.poster_id,
                p.title if p else "",
                ev.judge_id,
                j.email if j else "",
                j.judge_type.value if j and j.judge_type else "",
                ev.criteria1,
                ev.criteria2 if ev.criteria2 is not None else "",
                ev.criteria3,
                (ev.comments or "").replace("\n", " ").strip(),
                ev.submitted_at.isoformat() if ev.submitted_at else "",
                ev.submission_version,
                ev.first_submitted_at.isoformat() if ev.first_submitted_at else "",
                ev.last_submitted_at.isoformat() if ev.last_submitted_at else "",
            ]
        )
    data = buf.getvalue()
    return Response(
        content=data.encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="evaluations_export.csv"',
        },
    )


@router.get("/export/leaderboard")
def export_leaderboard_csv(
    track: Literal["research", "discovery_seeds"] = Query(
        ...,
        description="Must match GET /api/organizer/leaderboard",
    ),
    category: str | None = Query(None, description="Optional poster category filter"),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """CSV export of leaderboard rows; same ordering and scores as GET /leaderboard."""
    try:
        assert_leaderboard_release_allowed(db)
    except ValueError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    items = build_leaderboard_items(db, track, category)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(
        [
            "rank",
            "leaderboard_track",
            "poster_id",
            "title",
            "category",
            "student_name",
            "overall_score",
            "external_avg_score",
            "student_avg_score",
            "evaluation_count",
            "external_evaluation_count",
            "student_evaluation_count",
            "is_eligible",
            "status",
        ]
    )
    for row in items:
        w.writerow(
            [
                row.rank,
                track,
                row.poster_id,
                row.title,
                row.category,
                row.student_name,
                row.overall_score,
                row.external_avg_score,
                row.student_avg_score,
                row.evaluation_count,
                row.external_evaluation_count,
                row.student_evaluation_count,
                row.is_eligible,
                row.status,
            ]
        )
    data = buf.getvalue()
    safe_track = track.replace("_", "-")
    return Response(
        content=data.encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="leaderboard_{safe_track}.csv"',
        },
    )
