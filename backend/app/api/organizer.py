from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session
from typing import List
from app.core.database import get_db
from app.api.dependencies import get_current_organizer
from app.models.user import User
from app.models.poster import Poster
from app.models.evaluation import Evaluation
from app.models.assignment import Assignment
from app.schemas.poster import Poster as PosterSchema, PosterCreate, PosterUpdate
from app.schemas.user import User as UserSchema, UserCreate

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
    # TODO: Implement CSV parsing and bulk import
    return {"imported": 0, "errors": []}


@router.get("/judges", response_model=List[UserSchema])
def get_judges(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    from app.models.user import UserRole
    judges = db.query(User).filter(User.role == UserRole.JUDGE).all()
    return judges


@router.post("/judges", response_model=UserSchema)
def create_judge(
    judge: UserCreate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    from app.models.user import UserRole
    from app.core.security import get_password_hash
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
    # TODO: Implement CSV parsing and bulk import
    return {"imported": 0, "errors": []}


@router.get("/assignments")
def get_assignments(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    # TODO: Implement assignment retrieval
    return []


@router.post("/assignments/generate")
def generate_assignments(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    # TODO: Implement auto-assignment algorithm (6 judges per poster)
    return []


@router.post("/assignments/confirm")
def confirm_assignments(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    # TODO: Implement assignment confirmation
    return {"message": "Assignments confirmed"}


@router.get("/assignments/stats")
def get_assignment_stats(
    current_user: User = Depends(get_current_organizer), db: Session = Depends(get_db)
):
    # TODO: Implement assignment statistics
    return {
        "total_posters": 0,
        "total_judges": 0,
        "assignments_made": 0,
        "judges_per_poster": 0,
    }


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

