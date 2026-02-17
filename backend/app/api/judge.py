from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.api.dependencies import get_current_judge
from app.models.user import User
from app.models.poster import Poster
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment
from app.schemas.poster import Poster as PosterSchema
from app.schemas.evaluation import Evaluation as EvaluationSchema, EvaluationCreate

router = APIRouter()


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


@router.post("/evaluations/{poster_id}/draft")
def save_draft(
    poster_id: int,
    evaluation_data: EvaluationCreate,
    current_user: User = Depends(get_current_judge),
    db: Session = Depends(get_db),
):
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
    if existing and existing.submitted_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Evaluation already submitted",
        )

    # Create or update draft
    if existing:
        existing.criteria1 = evaluation_data.criteria1
        existing.criteria2 = evaluation_data.criteria2
        existing.criteria3 = evaluation_data.criteria3
        existing.comments = evaluation_data.comments
    else:
        evaluation = Evaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=evaluation_data.criteria1,
            criteria2=evaluation_data.criteria2,
            criteria3=evaluation_data.criteria3,
            comments=evaluation_data.comments,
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

    # Get or create evaluation
    evaluation = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.judge_id == current_user.id)
        .first()
    )

    if evaluation and evaluation.submitted_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Evaluation already submitted",
        )

    from datetime import datetime
    if evaluation:
        evaluation.criteria1 = evaluation_data.criteria1
        evaluation.criteria2 = evaluation_data.criteria2
        evaluation.criteria3 = evaluation_data.criteria3
        evaluation.comments = evaluation_data.comments
        evaluation.submitted_at = datetime.utcnow()
    else:
        evaluation = Evaluation(
            poster_id=poster_id,
            judge_id=current_user.id,
            criteria1=evaluation_data.criteria1,
            criteria2=evaluation_data.criteria2,
            criteria3=evaluation_data.criteria3,
            comments=evaluation_data.comments,
            submitted_at=datetime.utcnow(),
        )
        db.add(evaluation)

    db.commit()
    db.refresh(evaluation)
    return evaluation

