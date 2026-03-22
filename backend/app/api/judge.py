from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.api.dependencies import get_current_judge
from app.models.user import User
from app.models.poster import Poster
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment
from app.models.event_setting import EventSetting
from app.schemas.poster import Poster as PosterSchema
from app.schemas.evaluation import Evaluation as EvaluationSchema, EvaluationCreate
from pydantic import BaseModel

router = APIRouter()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class JudgeMeResponse(BaseModel):
    id: int
    email: str
    name: str
    judge_type: str | None
    is_available_for_event: bool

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
    )


@router.post("/checkin")
def checkin(
    current_user: User = Depends(get_current_judge), db: Session = Depends(get_db)
):
    """Mark current judge as checked in for the event. Only checked-in judges are included in auto-assignment."""
    current_user.is_available_for_event = True
    db.commit()
    return {"message": "Checked in successfully", "is_available_for_event": True}


@router.get("/tasks/summary", response_model=TasksSummaryResponse)
def get_tasks_summary(
    current_user: User = Depends(get_current_judge), db: Session = Depends(get_db)
):
    """Return assigned count, submitted count, and list of pending (not yet submitted) posters for the current judge."""
    assignments = db.query(Assignment).filter(Assignment.judge_id == current_user.id).all()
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
                        category=poster.category.value if hasattr(poster.category, "value") else str(poster.category),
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
    assignments = db.query(Assignment).filter(Assignment.judge_id == current_user.id).all()
    poster_ids = [assignment.poster_id for assignment in assignments]
    posters = db.query(Poster).filter(Poster.id.in_(poster_ids)).all()
    return posters


@router.get("/evaluations/{poster_id}", response_model=EvaluationSchema | None)
def get_evaluation(
    poster_id: int,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
    evaluation = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )
    return evaluation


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

    # Check if evaluation already exists and is submitted
    existing = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )
    # Create or update draft
    if existing:
        existing.criteria1 = evaluation_data.criteria1
        existing.criteria2 = evaluation_data.criteria2
        existing.criteria3 = evaluation_data.criteria3
        existing.comments = evaluation_data.comments
        existing.updated_at = _utcnow()
    else:
        now = _utcnow()
        evaluation = Evaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=evaluation_data.criteria1,
            criteria2=evaluation_data.criteria2,
            criteria3=evaluation_data.criteria3,
            comments=evaluation_data.comments,
            updated_at=now,
        )
        db.add(evaluation)

    db.commit()
    return {"message": "Draft saved"}


@router.post("/evaluations/{poster_id}/submit", response_model=EvaluationSchema)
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

    # Get or create evaluation (resubmit allowed: update and refresh submitted_at)
    evaluation = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )

    now = _utcnow()
    if evaluation:
        evaluation.criteria1 = evaluation_data.criteria1
        evaluation.criteria2 = evaluation_data.criteria2
        evaluation.criteria3 = evaluation_data.criteria3
        evaluation.comments = evaluation_data.comments
        evaluation.submitted_at = now
        evaluation.updated_at = now
    else:
        evaluation = Evaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=evaluation_data.criteria1,
            criteria2=evaluation_data.criteria2,
            criteria3=evaluation_data.criteria3,
            comments=evaluation_data.comments,
            submitted_at=now,
            updated_at=now,
        )
        db.add(evaluation)

    db.commit()
    db.refresh(evaluation)
    return evaluation

