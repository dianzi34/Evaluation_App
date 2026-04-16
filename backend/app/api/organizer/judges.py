import csv
import logging
from datetime import datetime, timedelta, timezone
from io import StringIO
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.core.security import create_access_token, get_password_hash
from app.api.organizer.common import get_or_create_event_setting
from app.api.organizer.schemas import JudgeLeaveBody, JudgesUploadResponse
from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.user import User, UserRole, JudgeType
from app.services import prd_allocation as prd_alloc
from app.schemas.user import User as UserSchema, UserCreate
from app.schemas.organizer import JudgeUpdate

router = APIRouter()
logger = logging.getLogger(__name__)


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
                checkin_at = j.checkin_at.isoformat() if getattr(j, "checkin_at", None) else None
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
                    "checkin_personal_email": getattr(j, "checkin_personal_email", None),
                    "checkin_at": checkin_at,
                    "judge_presence_status": getattr(j, "judge_presence_status", None),
                })
            except Exception as e:
                logger.warning("Skip judge id=%s: %s", getattr(j, "id", "?"), e)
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
            logger.warning("Upload response: skip judge id=%s: %s", getattr(j, "id", "?"), e)
    return JudgesUploadResponse(imported=imported, errors=errors, judges=judges)


@router.patch("/judges/{judge_id}", response_model=UserSchema)
def update_judge(
    judge_id: int,
    body: JudgeUpdate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """编辑评委信息（partial update）：name / judge_type / is_active / password 均可选。"""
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
    if body.judge_role is not None:
        judge.judge_role = body.judge_role
    if body.account_status is not None:
        judge.account_status = body.account_status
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
    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")

    db.query(Assignment).filter(Assignment.judge_id == judge_id).delete(synchronize_session=False)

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
    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .with_for_update()
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")

    if judge.judge_role != "backup":
        raise HTTPException(
            status_code=400,
            detail="Only backup judges can be activated",
        )

    if judge.account_status == "assigned":
        raise HTTPException(
            status_code=400,
            detail="Judge is already activated and checked in",
        )

    judge.account_status = "assigned"
    judge.token_version = (judge.token_version or 0) + 1
    judge.is_available_for_event = True
    if judge.checkin_at is None:
        judge.checkin_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(judge)

    token = create_access_token(
        data={"sub": str(judge.id), "role": "judge"},
        token_version=judge.token_version,
        expires_delta=timedelta(hours=4),
    )

    return {
        "judge_id": judge.id,
        "judge_type": judge.judge_type.value if judge.judge_type and hasattr(judge.judge_type, "value") else judge.judge_type,
        "qr_url": f"/qr-login?token={token}",
        "message": "Backup judge activated",
    }


@router.post("/judges/{judge_id}/regenerate-qr")
def regenerate_qr(
    judge_id: int,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Regenerate QR for any assigned judge — use when judge loses QR or account needs to be taken over."""
    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .with_for_update()
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")

    if judge.account_status != "assigned":
        raise HTTPException(
            status_code=400,
            detail="Judge is not currently assigned. Only assigned judges can have QR regenerated.",
        )

    judge.token_version = (judge.token_version or 0) + 1
    db.commit()
    db.refresh(judge)

    token = create_access_token(
        data={"sub": str(judge.id), "role": "judge"},
        token_version=judge.token_version,
        expires_delta=timedelta(hours=4),
    )

    return {
        "judge_id": judge.id,
        "judge_name": judge.name,
        "judge_type": judge.judge_type.value if judge.judge_type and hasattr(judge.judge_type, "value") else judge.judge_type,
        "qr_url": f"/qr-login?token={token}",
        "message": "QR regenerated — previous QR is now invalid",
    }



@router.post("/judges/{judge_id}/leave")
def judge_leave_event(
    judge_id: int,
    body: JudgeLeaveBody | None = None,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Mark judge as left; unsubmitted assignments become gap-pool rows; refill.

    Optional ``deactivate_account`` (debug): also disable login and check-in flags.
    """
    judge = (
        db.query(User)
        .filter(User.id == judge_id, User.role == UserRole.JUDGE)
        .first()
    )
    if not judge:
        raise HTTPException(status_code=404, detail="Judge not found")
    if judge.judge_presence_status == "left":
        raise HTTPException(status_code=400, detail="Judge has already left the event")
    opts = body or JudgeLeaveBody()
    es = get_or_create_event_setting(db)
    gaps_added, removed = prd_alloc.release_judge_assignments_to_gap_pool(db, judge)
    filled = prd_alloc.fill_free_gaps_loop(db, es)
    judge.judge_presence_status = "left"
    account_deactivated = False
    if opts.deactivate_account:
        judge.is_active = False
        judge.is_available_for_event = False
        account_deactivated = True
    db.commit()
    return {
        "gaps_added": gaps_added,
        "assignments_removed": removed,
        "assignments_filled_from_gaps": filled,
        "account_deactivated": account_deactivated,
    }
