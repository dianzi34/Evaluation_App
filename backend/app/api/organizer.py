from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query
from sqlalchemy.orm import Session, joinedload
from typing import List
import csv
import logging
from io import StringIO
from app.core.database import get_db
from app.core.security import get_password_hash
from app.api.dependencies import get_current_organizer
from app.models.user import User, UserRole, JudgeType
from app.models.poster import Poster, PosterCategory
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment
from app.models.event_setting import EventSetting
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
from app.schemas.organizer import ProgressItem, LeaderboardItem, JudgeUpdate, EvaluationWindowResponse, EvaluationWindowUpdate
from pydantic import BaseModel as PydanticBaseModel


class JudgesUploadResponse(PydanticBaseModel):
    imported: int
    errors: List[dict]
    judges: List[UserSchema]

    class Config:
        from_attributes = True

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


@router.get("/judges")
def get_judges(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
    search: str | None = Query(None),
    judge_type: str | None = Query(None, alias="judge_type"),
):
    """Return list of judges as plain dicts to avoid Pydantic serialization 500."""
    try:
        query = db.query(User).filter(User.role == UserRole.JUDGE)
        if search and isinstance(search, str) and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(
                (User.name.ilike(term)) | (User.email.ilike(term))
            )
        type_val = (judge_type or "").strip().lower() if isinstance(judge_type, str) else ""
        if type_val and type_val not in ("", "all", "all types"):
            if type_val in (JudgeType.EXTERNAL.value, JudgeType.STUDENT.value):
                query = query.filter(User.judge_type == JudgeType(type_val))
        judges_orm = query.order_by(User.id).all()
        out = []
        for j in judges_orm:
            try:
                role_val = j.role.value if hasattr(j.role, "value") else str(j.role)
                jtype_val = j.judge_type.value if j.judge_type and hasattr(j.judge_type, "value") else (str(j.judge_type) if j.judge_type else None)
                created = j.created_at.isoformat() if j.created_at else None
                out.append({
                    "id": j.id,
                    "email": j.email,
                    "name": j.name,
                    "role": role_val,
                    "judge_type": jtype_val,
                    "is_active": bool(j.is_active) if j.is_active is not None else True,
                    "created_at": created,
                    "is_available_for_event": bool(j.is_available_for_event) if j.is_available_for_event is not None else False,
                    "judge_role": j.judge_role,
                    "account_status": j.account_status,
                    "checkin_phone": j.checkin_phone,
                })
            except Exception as e:
                logging.getLogger(__name__).warning("Skip judge id=%s: %s", getattr(j, "id", "?"), e)
        return out
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load judges: {str(e)}",
        )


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


@router.post("/judges/upload", response_model=JudgesUploadResponse)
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
    raw_fields = list(reader.fieldnames or [])
    norm = lambda s: (s or "").strip().lstrip("\ufeff")
    normalized_fields = [norm(f) for f in raw_fields]
    required_fields = {"email", "name", "judge_type"}
    if not required_fields.issubset(set(normalized_fields)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV must contain columns: {', '.join(sorted(required_fields))}",
        )
    key_map = {norm(k): k for k in raw_fields}

    imported = 0
    errors: list[dict] = []

    try:
        # All users (email is unique globally; organizers and judges share the same table)
        existing_emails = {
            (email, role) for (email, role) in db.query(User.email, User.role).all()
        }
        existing_emails_set = {e for e, _ in existing_emails}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error when loading users: {str(e)}",
        )
    file_emails: set[str] = set()

    for row_index, row in enumerate(reader, start=2):
        email = (row.get(key_map["email"]) or "").strip()
        name = (row.get(key_map["name"]) or "").strip()
        judge_type_str = (row.get(key_map["judge_type"]) or "").strip().lower()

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

        if email in existing_emails_set:
            role_hint = next(
                (r.value for (e, r) in existing_emails if e == email), "other account"
            )
            errors.append(
                {
                    "row": row_index,
                    "message": f"Email already exists: {email} (used by {role_hint})",
                }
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
        existing_emails_set.add(email)
        imported += 1

    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to save judges (e.g. duplicate email): {str(e)}",
        )

    # Return current full judge list so frontend can update without refetch (skip any that fail to serialize)
    judges_orm = (
        db.query(User)
        .filter(User.role == UserRole.JUDGE)
        .order_by(User.id)
        .all()
    )
    judges = []
    for j in judges_orm:
        try:
            judges.append(UserSchema.model_validate(j))
        except Exception as e:
            logging.getLogger(__name__).warning("Upload response: skip judge id=%s: %s", getattr(j, "id", "?"), e)
    return {"imported": imported, "errors": errors, "judges": judges}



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
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type.isnot(None),
            User.judge_role == "regular",
            User.account_status == "assigned",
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
        ext_assigned = sum(1 for jid in assigned_ids if any(j.id == jid and j.judge_type == JudgeType.EXTERNAL for j in external_judges))
        stu_assigned = sum(1 for jid in assigned_ids if any(j.id == jid and j.judge_type == JudgeType.STUDENT for j in student_judges))
        missing = []
        if ext_assigned < external_per_poster:
            missing.append(f"{external_per_poster - ext_assigned} external judge(s)")
        if stu_assigned < student_per_poster:
            missing.append(f"{student_per_poster - stu_assigned} student judge(s)")
        if missing:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Not enough judges for poster '{poster.title}': missing {', '.join(missing)}. Ensure sufficient regular+assigned judges of each type are available.",
            )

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

        if submitted_count == 0:
            poster_status = "red"
        elif submitted_count < assigned_count:
            poster_status = "yellow"
        else:
            poster_status = "green"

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
    category: str | None = Query(None, description="Filter by poster category"),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """排行榜：external 平均×60% + student 平均×40%，按总分降序，含 in_progress 状态。"""
    from app.models.user import JudgeType

    poster_query = db.query(Poster)
    if category is not None:
        poster_query = poster_query.filter(Poster.category == category)
    posters = poster_query.all()

    items: List[LeaderboardItem] = []
    for poster in posters:
        submitted_evals = (
            db.query(Evaluation)
            .join(User, Evaluation.judge_id == User.id)
            .filter(
                Evaluation.poster_id == poster.id,
                Evaluation.submitted_at.isnot(None),
            )
            .options(joinedload(Evaluation.judge))
            .all()
        )

        external_scores: List[float] = []
        student_scores: List[float] = []

        for ev in submitted_evals:
            weighted = ev.criteria1 * 0.3 + ev.criteria2 * 0.4 + ev.criteria3 * 0.3
            judge_type = ev.judge.judge_type
            if judge_type == JudgeType.EXTERNAL:
                external_scores.append(weighted)
            elif judge_type == JudgeType.STUDENT:
                student_scores.append(weighted)

        external_avg = sum(external_scores) / len(external_scores) if external_scores else 0.0
        student_avg = sum(student_scores) / len(student_scores) if student_scores else 0.0
        overall_score = external_avg * 0.6 + student_avg * 0.4

        eval_count = len(submitted_evals)
        if len(external_scores) >= 3 and len(student_scores) >= 2:
            eval_status = "completed"
        else:
            eval_status = "in_progress"

        items.append(
            LeaderboardItem(
                rank=0,  # placeholder, assigned after sorting
                poster_id=poster.id,
                title=poster.title,
                category=poster.category.value if hasattr(poster.category, "value") else str(poster.category),
                student_name=poster.student_name,
                overall_score=round(overall_score, 4),
                external_avg_score=round(external_avg, 4),
                student_avg_score=round(student_avg, 4),
                evaluation_count=eval_count,
                status=eval_status,
            )
        )

    # Sort descending by overall_score, assign rank
    items.sort(key=lambda x: x.overall_score, reverse=True)
    for idx, item in enumerate(items, start=1):
        item.rank = idx

    return items


@router.patch("/judges/{judge_id}", response_model=UserSchema)
def update_judge(
    judge_id: int,
    body: JudgeUpdate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """编辑评委信息（partial update）：name / judge_type / is_active / password 均可选。"""
    from app.models.user import UserRole, JudgeType
    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")

    if body.name is not None:
        judge.name = body.name
    if body.judge_type is not None:
        judge.judge_type = JudgeType(body.judge_type)
    if body.is_active is not None:
        judge.is_active = body.is_active
    if body.is_available_for_event is not None:
        judge.is_available_for_event = body.is_available_for_event
    if body.password is not None:
        judge.hashed_password = get_password_hash(body.password)

    db.commit()
    db.refresh(judge)
    return judge


@router.delete("/judges/{judge_id}", status_code=200)
def delete_judge(
    judge_id: int,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """删除评委：若已有评价则软删除（is_active=False），同时硬删 assignments 记录。"""
    from app.models.user import UserRole

    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")

    # 删除该评委的所有 assignments（硬删）
    db.query(Assignment).filter(Assignment.judge_id == judge_id).delete(synchronize_session=False)

    # 若已有任意状态的 evaluations，软删除保护历史数据
    has_evaluations = (
        db.query(Evaluation).filter(Evaluation.judge_id == judge_id).first() is not None
    )
    if has_evaluations:
        judge.is_active = False
        db.commit()
        return {"message": "Judge deactivated (has evaluation history)"}

    db.delete(judge)
    db.commit()
    return {"message": "Deleted"}



@router.post("/judges/{judge_id}/activate")
def activate_judge(
    judge_id: int,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """激活 backup 评委：更新状态、自增 token_version（使旧 QR token 失效）、颁发新 QR URL。"""
    from datetime import timedelta
    from app.core.security import create_access_token

    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")

    if judge.judge_role != "backup":
        raise HTTPException(
            status_code=400,
            detail="Only backup judges can be activated",
        )

    judge.account_status = "assigned"
    judge.token_version = (judge.token_version or 0) + 1
    judge.is_available_for_event = True
    db.commit()
    db.refresh(judge)

    token = create_access_token(
        data={"sub": str(judge.id), "role": "judge"},
        token_version=judge.token_version,
        expires_delta=timedelta(minutes=15),
    )

    return {
        "judge_id": judge.id,
        "judge_type": judge.judge_type.value if judge.judge_type and hasattr(judge.judge_type, "value") else judge.judge_type,
        "qr_url": f"/qr-login?token={token}",
        "message": "Backup judge activated",
    }

def _get_or_create_event_setting(db: Session) -> EventSetting:
    row = db.query(EventSetting).filter(EventSetting.id == 1).first()
    if not row:
        row = EventSetting(id=1, evaluation_open=True)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/settings/evaluation-window", response_model=EvaluationWindowResponse)
def get_evaluation_window(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Get scoring window open/closed. When closed, judges cannot draft/submit/resubmit."""
    row = _get_or_create_event_setting(db)
    return EvaluationWindowResponse(evaluation_open=row.evaluation_open)


@router.patch("/settings/evaluation-window", response_model=EvaluationWindowResponse)
def update_evaluation_window(
    body: EvaluationWindowUpdate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Open or close the scoring window."""
    row = _get_or_create_event_setting(db)
    row.evaluation_open = body.evaluation_open
    db.commit()
    db.refresh(row)
    return EvaluationWindowResponse(evaluation_open=row.evaluation_open)

