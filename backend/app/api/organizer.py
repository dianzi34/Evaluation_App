from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query
from sqlalchemy.orm import Session, joinedload
from typing import List
import csv
from io import StringIO
from app.core.database import get_db
from app.api.dependencies import get_current_organizer
from app.models.user import User, UserRole, JudgeType
from app.models.poster import Poster, PosterCategory
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment
from app.schemas.poster import Poster as PosterSchema, PosterCreate, PosterUpdate
from app.schemas.user import User as UserSchema, UserCreate
from app.schemas.assignment import (
    AssignmentWithDetails,
    AssignmentCreate,
    AssignmentResponse,
    PosterSummary,
    JudgeSummary,
    AssignmentStatsResponse,
)
from app.core.security import get_password_hash

router = APIRouter()


# TODO: Implement all organizer endpoints
@router.get("/posters", response_model=List[PosterSchema])
def get_posters(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    posters = db.query(Poster).all()
    return posters


@router.post("/posters", response_model=PosterSchema)
def create_poster(
    poster: PosterCreate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    # TODO: Generate QR code
    import uuid
    qr_code = str(uuid.uuid4())
    db_poster = Poster(**poster.dict(), qr_code=qr_code)
    db.add(db_poster)
    db.commit()
    db.refresh(db_poster)
    return db_poster


@router.post("/posters/upload")
async def upload_posters_csv(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """CSV 批量导入海报：title, category, student_name 列必需。"""
    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to decode CSV file. Please use UTF-8 encoding.",
        )

    reader = csv.DictReader(StringIO(text))
    required_fields = {"title", "category", "student_name"}
    if not required_fields.issubset(set(reader.fieldnames or [])):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV must contain columns: {', '.join(sorted(required_fields))}",
        )

    imported = 0
    errors: list[dict] = []

    valid_categories = {c.value for c in PosterCategory}

    from uuid import uuid4

    for row_index, row in enumerate(reader, start=2):  # 数据从第 2 行开始
        title = (row.get("title") or "").strip()
        category = (row.get("category") or "").strip()
        student_name = (row.get("student_name") or "").strip()

        if not title or not category or not student_name:
            errors.append(
                {
                    "row": row_index,
                    "message": "title, category and student_name are required",
                }
            )
            continue

        if category not in valid_categories:
            errors.append({"row": row_index, "message": f"Invalid category: {category}"})
            continue

        qr_code = str(uuid4())
        db_poster = Poster(
            title=title,
            category=category,
            student_name=student_name,
            qr_code=qr_code,
        )
        db.add(db_poster)
        imported += 1

    db.commit()

    return {"imported": imported, "errors": errors}


@router.patch("/posters/{poster_id}", response_model=PosterSchema)
def update_poster(
    poster_id: int,
    poster_update: PosterUpdate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    db_poster = db.query(Poster).filter(Poster.id == poster_id).first()
    if not db_poster:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Poster not found"
        )

    update_data = poster_update.dict(exclude_unset=True)

    if "category" in update_data:
        category_value = (update_data["category"] or "").strip()
        valid_categories = {c.value for c in PosterCategory}
        if category_value not in valid_categories:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid category: {category_value}",
            )
        db_poster.category = category_value
        update_data.pop("category")

    for field, value in update_data.items():
        setattr(db_poster, field, value)

    db.commit()
    db.refresh(db_poster)
    return db_poster


@router.delete("/posters/{poster_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_poster(
    poster_id: int,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    db_poster = db.query(Poster).filter(Poster.id == poster_id).first()
    if not db_poster:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Poster not found"
        )

    # 若已有已提交评价，根据需求禁止删除
    has_submitted_evaluations = (
        db.query(Evaluation)
        .filter(Evaluation.poster_id == poster_id, Evaluation.submitted_at.isnot(None))
        .first()
        is not None
    )
    if has_submitted_evaluations:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete poster with submitted evaluations",
        )

    # 删除相关 assignments 再删 poster
    db.query(Assignment).filter(Assignment.poster_id == poster_id).delete()
    db.delete(db_poster)
    db.commit()

    return None


@router.get("/judges", response_model=List[UserSchema])
def get_judges(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    judges = db.query(User).filter(User.role == UserRole.JUDGE).all()
    return judges


@router.post("/judges", response_model=UserSchema)
def create_judge(
    judge: UserCreate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    if judge.role != UserRole.JUDGE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only judge role can be created through this endpoint",
        )
    hashed_password = get_password_hash(judge.password)
    db_judge = User(
        email=judge.email,
        name=judge.name,
        role=judge.role,
        judge_type=judge.judge_type,
        hashed_password=hashed_password,
    )
    db.add(db_judge)
    db.commit()
    db.refresh(db_judge)
    return db_judge


@router.post("/judges/upload")
async def upload_judges_csv(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """CSV 批量导入评委：email, name, judge_type 列必需。密码统一默认 1234。"""
    content = await file.read()
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to decode CSV file. Please use UTF-8 encoding.",
        )

    reader = csv.DictReader(StringIO(text))
    required_fields = {"email", "name", "judge_type"}
    if not required_fields.issubset(set(reader.fieldnames or [])):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV must contain columns: {', '.join(sorted(required_fields))}",
        )

    imported = 0
    errors: list[dict] = []

    existing_emails = {email for (email,) in db.query(User.email).all()}
    file_emails: set[str] = set()

    for row_index, row in enumerate(reader, start=2):
        email = (row.get("email") or "").strip()
        name = (row.get("name") or "").strip()
        judge_type_str = (row.get("judge_type") or "").strip().lower()

        if not email or not name or not judge_type_str:
            errors.append(
                {
                    "row": row_index,
                    "message": "email, name and judge_type are required",
                }
            )
            continue

        if email in file_emails:
            errors.append(
                {"row": row_index, "message": f"Duplicate email in file: {email}"}
            )
            continue
        file_emails.add(email)

        if email in existing_emails:
            errors.append(
                {"row": row_index, "message": f"Email already exists: {email}"}
            )
            continue

        if judge_type_str not in {
            JudgeType.EXTERNAL.value,
            JudgeType.STUDENT.value,
        }:
            errors.append(
                {
                    "row": row_index,
                    "message": f"Invalid judge_type: {judge_type_str}",
                }
            )
            continue

        judge_type = JudgeType(judge_type_str)
        default_password = "1234"
        hashed_password = get_password_hash(default_password)

        db_judge = User(
            email=email,
            name=name,
            role=UserRole.JUDGE,
            judge_type=judge_type,
            hashed_password=hashed_password,
        )
        db.add(db_judge)
        existing_emails.add(email)
        imported += 1

    db.commit()

    return {"imported": imported, "errors": errors}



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
        poster_summary = PosterSummary(
            id=p.id,
            title=p.title,
            category=p.category.value if hasattr(p.category, "value") else str(p.category),
            student_name=p.student_name,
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
    from app.models.user import UserRole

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

    assignment = Assignment(
        poster_id=body.poster_id,
        judge_id=body.judge_id,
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
    """Auto-assign judges to posters: 3 external + 2 student per poster, greedy balance workload."""
    from app.models.user import UserRole, JudgeType

    posters = db.query(Poster).all()
    judges = (
        db.query(User)
        .filter(User.role == UserRole.JUDGE, User.judge_type.isnot(None))
        .all()
    )
    external_judges = [j for j in judges if j.judge_type == JudgeType.EXTERNAL]
    student_judges = [j for j in judges if j.judge_type == JudgeType.STUDENT]

    if not posters:
        raise HTTPException(status_code=400, detail="No posters to assign")
    if not judges:
        raise HTTPException(status_code=400, detail="No judges available (need judge_type set)")

    # Clear existing assignments (full regenerate)
    db.query(Assignment).delete()
    db.commit()

    # Per-judge assignment count for greedy balance
    count: dict[int, int] = {j.id: 0 for j in judges}
    external_per_poster = 3
    student_per_poster = 2
    total_created = 0

    for poster in posters:
        assigned_ids: set[int] = set()

        def pick(n: int, pool: list, typ: str) -> None:
            nonlocal total_created
            pool_sorted = sorted(pool, key=lambda j: count[j.id])
            for j in pool_sorted:
                if n <= 0:
                    break
                if j.id in assigned_ids:
                    continue
                assigned_ids.add(j.id)
                db.add(
                    Assignment(
                        poster_id=poster.id,
                        judge_id=j.id,
                        assignment_type="auto",
                        is_confirmed=False,
                    )
                )
                count[j.id] += 1
                total_created += 1
                n -= 1

        need_ext = external_per_poster
        need_stu = student_per_poster
        pick(need_ext, external_judges, "external")
        pick(need_stu, student_judges, "student")
        # If not enough of one type, fill with the other (5 total per poster)
        still_need = 5 - len(assigned_ids)
        if still_need > 0:
            pick(still_need, student_judges + external_judges, "fill")

    db.commit()

    num_posters = len(posters)
    return {
        "generated": total_created,
        "message": f"Successfully assigned 5 judges (3 external, 2 student) to each of {num_posters} posters",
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
    from app.models.user import UserRole, JudgeType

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


@router.get("/progress")
def get_progress(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    # TODO: Implement progress monitoring
    return []


@router.get("/leaderboard")
def get_leaderboard(
    category: str | None = None,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    # TODO: Implement leaderboard calculation (60% external + 40% student)
    return []

