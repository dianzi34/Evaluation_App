from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from pydantic import BaseModel

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.models.assignment import Assignment
from app.models.gap_pool import GapPool
from app.models.poster import Poster
from app.models.user import User, UserRole, JudgeType
from app.schemas.assignment import (
    AssignmentWithDetails,
    AssignmentCreate,
    AssignmentResponse,
    PosterSummary,
    JudgeSummary,
    AssignmentStatsResponse,
)

router = APIRouter()


class GapPoolItem(BaseModel):
    id: int
    poster_id: int
    poster_title: str
    slot_type: str
    status: str
    reason: str

    class Config:
        from_attributes = True


@router.get("/assignments/gap-pool", response_model=List[GapPoolItem])
def get_gap_pool(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Return all gap-pool rows (free + reserved) with poster title."""
    rows = db.query(GapPool).options(joinedload(GapPool.poster)).order_by(GapPool.poster_id, GapPool.slot_type).all()
    return [
        GapPoolItem(
            id=r.id,
            poster_id=r.poster_id,
            poster_title=r.poster.title if r.poster else f"Poster {r.poster_id}",
            slot_type=r.slot_type,
            status=r.status,
            reason=r.reason,
        )
        for r in rows
    ]


class GapAssignBody(BaseModel):
    judge_id: int


@router.post("/assignments/gap-pool/{gap_id}/assign", response_model=AssignmentResponse)
def assign_from_gap_pool(
    gap_id: int,
    body: GapAssignBody,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Manually assign a gap-pool slot to a judge and remove the gap row."""
    gap = db.query(GapPool).filter(GapPool.id == gap_id).first()
    if not gap:
        raise HTTPException(status_code=404, detail="Gap pool item not found")

    judge = db.query(User).filter(User.id == body.judge_id, User.role == UserRole.JUDGE).first()
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")
    if judge.judge_presence_status == "left":
        raise HTTPException(status_code=400, detail="Cannot assign to a judge who has left the event")

    judge_type_val = judge.judge_type.value if judge.judge_type else None
    if judge_type_val != gap.slot_type:
        raise HTTPException(
            status_code=400,
            detail=f"Slot type mismatch: gap requires '{gap.slot_type}' but judge is '{judge_type_val}'",
        )

    dup = db.query(Assignment).filter(
        Assignment.poster_id == gap.poster_id,
        Assignment.judge_id == body.judge_id,
    ).first()
    if dup:
        raise HTTPException(status_code=400, detail="Judge is already assigned to this poster")

    assignment = Assignment(
        poster_id=gap.poster_id,
        judge_id=body.judge_id,
        slot_type=gap.slot_type,
        assignment_type="manual",
        is_confirmed=False,
    )
    db.add(assignment)
    db.delete(gap)
    db.commit()
    db.refresh(assignment)
    return assignment


@router.get("/assignments", response_model=List[AssignmentWithDetails])
def get_assignments(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
    poster_id: int | None = Query(None, description="Filter by poster"),
    judge_id: int | None = Query(None, description="Filter by judge"),
):
    """Get all assignments with poster and judge details."""
    query = (
        db.query(Assignment)
        .options(
            joinedload(Assignment.poster),
            joinedload(Assignment.judge),
        )
    )
    if poster_id is not None:
        query = query.filter(Assignment.poster_id == poster_id)
    if judge_id is not None:
        query = query.filter(Assignment.judge_id == judge_id)
    assignments = query.all()

    result = []
    for a in assignments:
        p = a.poster
        j = a.judge
        lt = p.leaderboard_track
        lt_str = lt.value if hasattr(lt, "value") else str(lt)
        poster_summary = PosterSummary(
            id=p.id,
            title=p.title,
            category=p.category.value if hasattr(p.category, "value") else str(p.category),
            student_name=p.student_name,
            leaderboard_track=lt_str,
        )
        judge_summary = JudgeSummary(
            id=j.id,
            name=j.name,
            email=j.email,
            judge_type=j.judge_type.value if j.judge_type else None,
        )
        result.append(
            AssignmentWithDetails(
                id=a.id,
                poster_id=a.poster_id,
                judge_id=a.judge_id,
                slot_type=a.slot_type,
                is_confirmed=a.is_confirmed,
                assignment_type=a.assignment_type,
                poster=poster_summary,
                judge=judge_summary,
            )
        )
    return result


@router.post("/assignments", response_model=AssignmentResponse)
def create_assignment_manual(
    body: AssignmentCreate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Manually add one judge to one poster (assignment_type=manual)."""
    poster = db.query(Poster).filter(Poster.id == body.poster_id).first()
    if not poster:
        raise HTTPException(status_code=404, detail="Poster not found")
    judge = db.query(User).filter(User.id == body.judge_id, User.role == UserRole.JUDGE).first()
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")
    existing = (
        db.query(Assignment)
        .filter(Assignment.poster_id == body.poster_id, Assignment.judge_id == body.judge_id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="This judge is already assigned to this poster")

    if judge.judge_type is None:
        raise HTTPException(
            status_code=400,
            detail="Judge must have judge_type set to assign slot_type (external/student)",
        )

    jt = judge.judge_type.value if hasattr(judge.judge_type, "value") else str(judge.judge_type)
    cap = poster.external_slots if jt == "external" else poster.student_slots
    current = (
        db.query(Assignment)
        .filter(Assignment.poster_id == body.poster_id, Assignment.slot_type == jt)
        .count()
    )
    if current >= cap:
        raise HTTPException(
            status_code=400,
            detail=f"Poster already has {current}/{cap} {jt} judges assigned",
        )

    assignment = Assignment(
        poster_id=body.poster_id,
        judge_id=body.judge_id,
        slot_type=judge.judge_type.value,
        assignment_type="manual",
        is_confirmed=False,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return assignment


@router.post("/assignments/confirm")
def confirm_assignments(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    """Set all assignments to confirmed (is_confirmed=True)."""
    db.query(Assignment).update({Assignment.is_confirmed: True}, synchronize_session=False)
    db.commit()
    confirmed_count = db.query(Assignment).count()
    return {
        "message": "All assignments confirmed",
        "confirmed_count": confirmed_count,
    }


@router.get("/assignments/stats", response_model=AssignmentStatsResponse)
def get_assignment_stats(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    """Return assignment statistics: poster count, judge count, assignment count, averages."""
    total_posters = db.query(Poster).count()
    total_judges = db.query(User).filter(User.role == UserRole.JUDGE).count()
    external_judges = (
        db.query(User).filter(User.role == UserRole.JUDGE, User.judge_type == JudgeType.EXTERNAL).count()
    )
    student_judges = (
        db.query(User).filter(User.role == UserRole.JUDGE, User.judge_type == JudgeType.STUDENT).count()
    )
    assignments_made = db.query(Assignment).count()

    avg_judges_per_poster = assignments_made / total_posters if total_posters else 0.0
    avg_posters_per_judge = assignments_made / total_judges if total_judges else 0.0

    return AssignmentStatsResponse(
        total_posters=total_posters,
        total_judges=total_judges,
        external_judges=external_judges,
        student_judges=student_judges,
        assignments_made=assignments_made,
        avg_judges_per_poster=round(avg_judges_per_poster, 2),
        avg_posters_per_judge=round(avg_posters_per_judge, 2),
    )


@router.delete("/assignments/{assignment_id}", status_code=204)
def delete_assignment(
    assignment_id: int,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Remove one assignment (e.g. judge absent). Evaluation for this pair is kept."""
    assignment = db.query(Assignment).filter(Assignment.id == assignment_id).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    db.delete(assignment)
    db.commit()
    return None
