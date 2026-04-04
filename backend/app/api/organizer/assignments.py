import math
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.models.assignment import Assignment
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


@router.post("/assignments/generate")
def generate_assignments(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    """Auto-assign: 3 external + 2 student per poster (pool judges only: judge_role=regular)."""
    _NULL_CHECKIN_SORT = datetime.max.replace(tzinfo=timezone.utc)

    def _by_checkin(judges_list: list) -> list:
        return sorted(
            judges_list,
            key=lambda j: (
                j.checkin_at if j.checkin_at is not None else _NULL_CHECKIN_SORT,
                j.id,
            ),
        )

    posters = db.query(Poster).all()
    judges = (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type.isnot(None),
            User.judge_role == "regular",
            User.account_status == "assigned",
            User.is_available_for_event.is_(True),
        )
        .all()
    )
    external_judges = [j for j in judges if j.judge_type == JudgeType.EXTERNAL]
    student_judges = [j for j in judges if j.judge_type == JudgeType.STUDENT]

    if not posters:
        raise HTTPException(status_code=400, detail="No posters to assign")
    if not judges:
        raise HTTPException(
            status_code=400,
            detail="No judges available. Ensure judges have judge_type set and have checked in (is_available_for_event).",
        )

    ext_sorted = _by_checkin(external_judges)
    stu_sorted = _by_checkin(student_judges)
    n_e, n_s = len(ext_sorted), len(stu_sorted)
    if n_e < 3:
        raise HTTPException(
            status_code=400,
            detail="Need at least 3 checked-in external judges (3 external slots per poster).",
        )
    if n_s < 2:
        raise HTTPException(
            status_code=400,
            detail="Need at least 2 checked-in student judges (2 student slots per poster).",
        )

    posters_sorted = sorted(posters, key=lambda p: p.id)
    p_count = len(posters_sorted)
    chunk_e = max(1, math.ceil(p_count / n_e))
    chunk_s = max(1, math.ceil(p_count / n_s))

    db.query(Assignment).delete()
    db.commit()

    external_per_poster = 3
    student_per_poster = 2
    total_created = 0

    for pos, poster in enumerate(posters_sorted):
        b_e = pos // chunk_e
        b_s = pos // chunk_s
        assigned_ids: set[int] = set()

        for k in range(external_per_poster):
            j = ext_sorted[(b_e + k) % n_e]
            if j.id in assigned_ids:
                db.rollback()
                raise HTTPException(
                    status_code=400,
                    detail="External judge pool too small for distinct assignments on this poster (need ≥3 external).",
                )
            assigned_ids.add(j.id)
            db.add(
                Assignment(
                    poster_id=poster.id,
                    judge_id=j.id,
                    slot_type="external",
                    assignment_type="auto",
                    is_confirmed=False,
                )
            )
            total_created += 1

        for k in range(student_per_poster):
            j = stu_sorted[(b_s + k) % n_s]
            if j.id in assigned_ids:
                db.rollback()
                raise HTTPException(
                    status_code=400,
                    detail="Student judge pool too small for distinct assignments on this poster (need ≥2 student).",
                )
            assigned_ids.add(j.id)
            db.add(
                Assignment(
                    poster_id=poster.id,
                    judge_id=j.id,
                    slot_type="student",
                    assignment_type="auto",
                    is_confirmed=False,
                )
            )
            total_created += 1

    db.commit()

    num_posters = len(posters_sorted)
    return {
        "generated": total_created,
        "chunk_external": chunk_e,
        "chunk_student": chunk_s,
        "message": (
            f"Assigned 5 judges (3 external, 2 student) to each of {num_posters} posters "
            f"(poster order by id; external block size={chunk_e}, student block size={chunk_s})."
        ),
    }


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
