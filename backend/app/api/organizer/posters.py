import csv
import uuid
from io import StringIO
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.poster import Poster
from app.models.user import User
from app.schemas.poster import Poster as PosterSchema, PosterCreate, PosterUpdate
from app.utils.leaderboard_track import coerce_leaderboard_track

router = APIRouter()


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
    qr_code = str(uuid.uuid4())
    data = poster.dict()
    data["leaderboard_track"] = coerce_leaderboard_track(data.get("leaderboard_track"))
    db_poster = Poster(**data, qr_code=qr_code)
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
    """CSV 批量导入海报：title, category, student_name 列必需。

    行顺序即插入顺序；``id`` 由数据库自增分配，CSV 中无 id 列（与 seed 脚本相同）。
    """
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

    from uuid import uuid4

    for row_index, row in enumerate(reader, start=2):
        title = (row.get("title") or "").strip()
        # Normalize: replace comma-separated multi-values with " / "
        raw_category = (row.get("category") or "").strip().rstrip(" ,")
        category = ", ".join(part.strip() for part in raw_category.split(",") if part.strip())
        category = category.replace(", ", " / ")
        student_name = (row.get("student_name") or "").strip()
        instructor = (row.get("instructor") or "").strip() or None

        if not title or not category or not student_name:
            errors.append(
                {
                    "row": row_index,
                    "message": "title, category and student_name are required",
                }
            )
            continue

        track_raw = (row.get("leaderboard_track") or "").strip().lower()
        try:
            track_val = coerce_leaderboard_track(track_raw if track_raw else "research")
        except ValueError:
            errors.append(
                {
                    "row": row_index,
                    "message": f"Invalid leaderboard_track: {track_raw!r} (use research or discovery_seeds)",
                }
            )
            continue

        qr_code = str(uuid4())
        poster_kwargs: dict = dict(
            title=title,
            category=category,
            student_name=student_name,
            instructor=instructor,
            leaderboard_track=track_val,
            qr_code=qr_code,
        )
        raw_id = (row.get("id") or "").strip()
        if raw_id:
            try:
                poster_kwargs["id"] = int(raw_id)
            except ValueError:
                pass
        db_poster = Poster(**poster_kwargs)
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
        if not category_value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="category cannot be empty",
            )
        db_poster.category = category_value
        update_data.pop("category")

    if "leaderboard_track" in update_data and update_data["leaderboard_track"] is not None:
        try:
            update_data["leaderboard_track"] = coerce_leaderboard_track(
                str(update_data["leaderboard_track"])
            )
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="leaderboard_track must be 'research' or 'discovery_seeds'",
            )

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

    db.query(Assignment).filter(Assignment.poster_id == poster_id).delete()
    db.delete(db_poster)
    db.commit()

    return None
