from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.api.dependencies import get_current_judge
from app.models.user import User
from app.models.poster import LeaderboardTrack, Poster
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment
from app.models.bpc_evaluation import BpcEvaluation
from app.models.event_setting import EventSetting
from app.models.in_app_message import InAppMessage, MessageReceipt
from app.schemas.poster import Poster as PosterSchema
from app.schemas.in_app_message import JudgeMessageItem
from app.schemas.evaluation import (
    Evaluation as EvaluationSchema,
    EvaluationCreate,
    EvaluationGetResponse,
    EvaluationSubmitResponse,
)
from app.schemas.bpc_evaluation import (
    BpcEvaluation as BpcEvaluationSchema,
    BpcEvaluationCreate,
    BpcEvaluationGetResponse,
)
from pydantic import BaseModel

router = APIRouter()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _criteria_c1_c2_c3_for_poster(
    poster: Poster,
    data: EvaluationCreate,
) -> tuple[int, int | None, int]:
    """Discovery+Seeds: do not persist C2 (Execution). Research: C2 required."""
    c1, c3 = data.criteria1, data.criteria3
    if poster.leaderboard_track == LeaderboardTrack.DISCOVERY_SEEDS:
        return (c1, None, c3)
    if data.criteria2 is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="criteria2 is required for Research track posters",
        )
    return (c1, data.criteria2, c3)


class JudgeMeResponse(BaseModel):
    id: int
    email: str
    name: str
    judge_type: str | None
    is_available_for_event: bool
    account_number: int | None

    class Config:
        from_attributes = True


class PendingTaskItem(BaseModel):
    poster_id: int
    title: str
    category: str

    class Config:
        from_attributes = True


class TasksSummaryResponse(BaseModel):
    assigned_count: int
    submitted_count: int
    pending: List[PendingTaskItem]


@router.get("/me", response_model=JudgeMeResponse)
def get_me(current_user: User = Depends(get_current_judge)):
    """Return current judge profile including check-in status. Used to decide whether to show check-in card."""
    return JudgeMeResponse(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        judge_type=current_user.judge_type.value if current_user.judge_type else None,
        is_available_for_event=current_user.is_available_for_event or False,
        account_number=current_user.account_number,
    )


@router.post("/checkin")
def checkin(
    current_user: User = Depends(get_current_judge), db: Session = Depends(get_db)
):
    """Mark current judge as checked in for the event. Only checked-in judges are included in auto-assignment."""
    now = _utcnow()
    if current_user.checkin_at is None:
        current_user.checkin_at = now
    current_user.is_available_for_event = True
    db.commit()
    return {"message": "Checked in successfully", "is_available_for_event": True}


@router.get("/tasks/summary", response_model=TasksSummaryResponse)
def get_tasks_summary(
    current_user: User = Depends(get_current_judge), db: Session = Depends(get_db)
):
    """Return assigned count, submitted count, and list of pending (not yet submitted) posters for the current judge."""
    assignments = db.query(Assignment).filter(
        Assignment.judge_id == current_user.id).all()
    assigned_count = len(assignments)
    submitted_count = 0
    pending_items: List[PendingTaskItem] = []
    for a in assignments:
        ev = (
            db.query(Evaluation)
            .filter(Evaluation.poster_id == a.poster_id, Evaluation.judge_id == current_user.id)
            .first()
        )
        if ev and ev.submitted_at is not None:
            submitted_count += 1
        else:
            poster = db.query(Poster).filter(Poster.id == a.poster_id).first()
            if poster:
                pending_items.append(
                    PendingTaskItem(
                        poster_id=poster.id,
                        title=poster.title,
                        category=poster.category.value if hasattr(
                            poster.category, "value") else str(poster.category),
                    )
                )
    return TasksSummaryResponse(
        assigned_count=assigned_count,
        submitted_count=submitted_count,
        pending=pending_items,
    )


@router.get("/posters", response_model=List[PosterSchema])
def get_assigned_posters(
    current_user: User = Depends(get_current_judge), db: Session = Depends(get_db)
):
    assignments = db.query(Assignment).filter(
        Assignment.judge_id == current_user.id).all()
    poster_ids = [assignment.poster_id for assignment in assignments]
    posters = db.query(Poster).filter(Poster.id.in_(poster_ids)).all()
    bpc_submitted_ids = set(
        row.poster_id for row in db.query(BpcEvaluation.poster_id).filter(
            BpcEvaluation.judge_id == current_user.id,
            BpcEvaluation.poster_id.in_(poster_ids),
            BpcEvaluation.submitted_at.isnot(None),
        )
    )
    result = []
    for poster in posters:
        d = {c.name: getattr(poster, c.name) for c in poster.__table__.columns}
        d['bpc_submitted'] = poster.id in bpc_submitted_ids
        result.append(PosterSchema.model_validate(d))
    return result


@router.get("/evaluations/{poster_id}", response_model=EvaluationGetResponse)
def get_evaluation(
    poster_id: int,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    assignment = (
        db.query(Assignment)
        .filter(Assignment.poster_id == poster_id, Assignment.judge_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poster not assigned to this judge",
        )
    poster = db.query(Poster).filter(Poster.id == poster_id).first()
    if not poster:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not found")
    evaluation = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )
    ev_out = EvaluationSchema.model_validate(evaluation, from_attributes=True) if evaluation else None
    return EvaluationGetResponse(
        evaluation=ev_out,
        poster_leaderboard_track=poster.leaderboard_track,
    )


@router.get("/messages/unread-count")
def get_messages_unread_count(
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    n = (
        db.query(MessageReceipt)
        .filter(
            MessageReceipt.user_id == current_user.id,
            MessageReceipt.is_read.is_(False),
        )
        .count()
    )
    return {"count": n}


@router.get("/messages", response_model=List[JudgeMessageItem])
def list_my_messages(
    unread_only: bool = Query(False),
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    q = (
        db.query(MessageReceipt, InAppMessage)
        .join(InAppMessage, MessageReceipt.message_id == InAppMessage.id)
        .filter(MessageReceipt.user_id == current_user.id)
        .order_by(InAppMessage.id.desc())
    )
    if unread_only:
        q = q.filter(MessageReceipt.is_acknowledged.is_(False))
    rows = q.all()
    out: List[JudgeMessageItem] = []
    for rec, msg in rows:
        out.append(
            JudgeMessageItem(
                receipt_id=rec.id,
                message_id=msg.id,
                title=msg.title,
                content=msg.content,
                priority=msg.priority,
                is_read=bool(rec.is_read),
                is_acknowledged=bool(rec.is_acknowledged),
                created_at=msg.created_at,
            )
        )
    return out


@router.post("/messages/{receipt_id}/read")
def mark_message_read(
    receipt_id: int,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(MessageReceipt)
        .filter(
            MessageReceipt.id == receipt_id,
            MessageReceipt.user_id == current_user.id,
        )
        .first()
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Receipt not found")
    now = _utcnow()
    rec.is_read = True
    rec.read_at = now
    db.commit()
    return {"ok": True}


@router.post("/messages/{receipt_id}/ack")
def mark_message_ack(
    receipt_id: int,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(MessageReceipt)
        .filter(
            MessageReceipt.id == receipt_id,
            MessageReceipt.user_id == current_user.id,
        )
        .first()
    )
    if not rec:
        raise HTTPException(status_code=404, detail="Receipt not found")
    now = _utcnow()
    rec.is_acknowledged = True
    rec.acknowledged_at = now
    rec.is_read = True
    if rec.read_at is None:
        rec.read_at = now
    db.commit()
    return {"ok": True}


def _is_evaluation_open(db: Session) -> bool:
    row = db.query(EventSetting).filter(EventSetting.id == 1).first()
    return row.evaluation_open if row else True


@router.post("/evaluations/{poster_id}/draft")
def save_draft(
    poster_id: int,
    evaluation_data: EvaluationCreate,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    if not _is_evaluation_open(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Scoring window is closed",
        )
    # Check if assignment exists
    assignment = (
        db.query(Assignment)
        .filter(Assignment.poster_id == poster_id, Assignment.judge_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poster not assigned to this judge",
        )

    poster = db.query(Poster).filter(Poster.id == poster_id).first()
    if not poster:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not found")
    c1, c2, c3 = _criteria_c1_c2_c3_for_poster(poster, evaluation_data)

    # Check if evaluation already exists and is submitted
    existing = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )
    # Create or update draft
    if existing:
        existing.criteria1 = c1
        existing.criteria2 = c2
        existing.criteria3 = c3
        existing.comments = evaluation_data.comments
        existing.updated_at = _utcnow()
    else:
        now = _utcnow()
        evaluation = Evaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=c1,
            criteria2=c2,
            criteria3=c3,
            comments=evaluation_data.comments,
            submission_version=0,
            updated_at=now,
        )
        db.add(evaluation)

    db.commit()
    return {"message": "Draft saved"}


@router.post("/evaluations/{poster_id}/submit", response_model=EvaluationSubmitResponse)
def submit_evaluation(
    poster_id: int,
    evaluation_data: EvaluationCreate,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    if not _is_evaluation_open(db):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Scoring window is closed",
        )
    # Check if assignment exists
    assignment = (
        db.query(Assignment)
        .filter(Assignment.poster_id == poster_id, Assignment.judge_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Poster not assigned to this judge",
        )

    poster = db.query(Poster).filter(Poster.id == poster_id).first()
    if not poster:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not found")
    c1, c2, c3 = _criteria_c1_c2_c3_for_poster(poster, evaluation_data)

    # Get or create evaluation (resubmit: only last_submitted_at + version++; first submit sets first/last)
    evaluation = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )

    now = _utcnow()
    is_first_submit = True
    if evaluation:
        is_first_submit = evaluation.first_submitted_at is None
        evaluation.criteria1 = c1
        evaluation.criteria2 = c2
        evaluation.criteria3 = c3
        evaluation.comments = evaluation_data.comments
        evaluation.submitted_at = now
        evaluation.last_submitted_at = now
        evaluation.updated_at = now
        if is_first_submit:
            evaluation.first_submitted_at = now
            evaluation.submission_version = 1
        else:
            evaluation.submission_version = (
                evaluation.submission_version or 0) + 1
    else:
        evaluation = Evaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=c1,
            criteria2=c2,
            criteria3=c3,
            comments=evaluation_data.comments,
            submitted_at=now,
            first_submitted_at=now,
            last_submitted_at=now,
            submission_version=1,
            updated_at=now,
        )
        db.add(evaluation)

    db.commit()
    db.refresh(evaluation)

    gap_assigned_poster_id = None
    # PRD: after first successful submit per poster, try to assign one gap task (shared with Phase B).
    if is_first_submit:
        es = db.query(EventSetting).filter(EventSetting.id == 1).first()
        if es is not None and es.phase2_triggered_at is not None:
            from app.services.prd_allocation import try_assign_one_gap_after_submit

            gap_assigned_poster_id = try_assign_one_gap_after_submit(db, current_user, es)
            if gap_assigned_poster_id is not None:
                db.commit()

    base = EvaluationSchema.model_validate(evaluation, from_attributes=True)
    return EvaluationSubmitResponse(
        **base.model_dump(),
        gap_assigned_poster_id=gap_assigned_poster_id,
    )


# ──────────────────────────────────────────
# BPC Award evaluation endpoints
# ──────────────────────────────────────────


@router.get("/bpc-evaluations/{poster_id}", response_model=BpcEvaluationGetResponse)
def get_bpc_evaluation(
    poster_id: int,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    assignment = (
        db.query(Assignment)
        .filter(Assignment.poster_id == poster_id, Assignment.judge_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not assigned to this judge")
    ev = (
        db.query(BpcEvaluation)
        .filter(BpcEvaluation.poster_id == poster_id, BpcEvaluation.judge_id == current_user.id)
        .first()
    )
    ev_out = BpcEvaluationSchema.model_validate(ev, from_attributes=True) if ev else None
    return BpcEvaluationGetResponse(evaluation=ev_out)


@router.post("/bpc-evaluations/{poster_id}/draft")
def save_bpc_draft(
    poster_id: int,
    data: BpcEvaluationCreate,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    if not _is_evaluation_open(db):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Scoring window is closed")
    assignment = (
        db.query(Assignment)
        .filter(Assignment.poster_id == poster_id, Assignment.judge_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not assigned to this judge")

    existing = (
        db.query(BpcEvaluation)
        .filter(BpcEvaluation.poster_id == poster_id, BpcEvaluation.judge_id == current_user.id)
        .first()
    )
    if existing:
        existing.criteria1 = data.criteria1
        existing.criteria2 = data.criteria2
        existing.criteria3 = data.criteria3
        existing.criteria4 = data.criteria4
        existing.updated_at = _utcnow()
    else:
        db.add(BpcEvaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=data.criteria1,
            criteria2=data.criteria2,
            criteria3=data.criteria3,
            criteria4=data.criteria4,
            submission_version=0,
        ))
    db.commit()
    return {"message": "BPC draft saved"}


@router.post("/bpc-evaluations/{poster_id}/submit", response_model=BpcEvaluationSchema)
def submit_bpc_evaluation(
    poster_id: int,
    data: BpcEvaluationCreate,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    if not _is_evaluation_open(db):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Scoring window is closed")
    assignment = (
        db.query(Assignment)
        .filter(Assignment.poster_id == poster_id, Assignment.judge_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Poster not assigned to this judge")

    ev = (
        db.query(BpcEvaluation)
        .filter(BpcEvaluation.poster_id == poster_id, BpcEvaluation.judge_id == current_user.id)
        .first()
    )
    now = _utcnow()
    if ev:
        is_first = ev.first_submitted_at is None
        ev.criteria1 = data.criteria1
        ev.criteria2 = data.criteria2
        ev.criteria3 = data.criteria3
        ev.criteria4 = data.criteria4
        ev.submitted_at = now
        ev.last_submitted_at = now
        ev.updated_at = now
        if is_first:
            ev.first_submitted_at = now
            ev.submission_version = 1
        else:
            ev.submission_version = (ev.submission_version or 0) + 1
    else:
        ev = BpcEvaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=data.criteria1,
            criteria2=data.criteria2,
            criteria3=data.criteria3,
            criteria4=data.criteria4,
            submitted_at=now,
            first_submitted_at=now,
            last_submitted_at=now,
            submission_version=1,
        )
        db.add(ev)
    db.commit()
    db.refresh(ev)
    return BpcEvaluationSchema.model_validate(ev, from_attributes=True)
