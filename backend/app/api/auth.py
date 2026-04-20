from datetime import datetime, timedelta
from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import verify_password, create_access_token
from app.core.config import settings
from app.models.user import User
from app.models.organizer_user import OrganizerUser
from app.schemas.auth import LoginRequest, OrganizerLoginRequest, Token

router = APIRouter()

# In-memory rate limit store: ip -> list of failure timestamps
_recover_failures: dict[str, list[datetime]] = defaultdict(list)
_RECOVER_WINDOW = timedelta(minutes=5)
_RECOVER_MAX_FAILURES = 3


@router.post("/login", response_model=Token)
def login(credentials: LoginRequest, db: Session = Depends(get_db)):
    """
    Login endpoint - All accounts use hardcoded passwords.
    No real authentication required for MVP.
    """
    email_norm = (credentials.email or "").strip().lower()
    password_plain = (credentials.password or "").strip()
    user = db.query(User).filter(func.lower(User.email) == email_norm).first()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # For MVP: Simple password check (all accounts use hardcoded password)
    # In production, this would use verify_password(credentials.password, user.hashed_password)
    if not verify_password(password_plain, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user",
        )
    
    access_token_expires = timedelta(hours=settings.JWT_EXPIRY_HOURS)
    access_token = create_access_token(
        data={"sub": str(user.id), "role": user.role.value}, expires_delta=access_token_expires
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user.id,
        "role": user.role.value,
    }


@router.post("/organizer-login", response_model=Token)
def organizer_login(credentials: OrganizerLoginRequest, db: Session = Depends(get_db)):
    username_norm = (credentials.username or "").strip().lower()
    password_plain = (credentials.password or "").strip()
    org_user = db.query(OrganizerUser).filter(
        func.lower(OrganizerUser.username) == username_norm
    ).first()

    if not org_user or not verify_password(password_plain, org_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = org_user.user
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user",
        )

    access_token_expires = timedelta(hours=settings.JWT_EXPIRY_HOURS)
    access_token = create_access_token(
        data={
            "sub": str(user.id),
            "role": user.role.value,
            "organizer_username": org_user.username,
        },
        expires_delta=access_token_expires,
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user.id,
        "role": user.role.value,
        "username": org_user.username,
    }


from fastapi import Query
from app.core.security import decode_access_token


@router.get("/qr-login")
def qr_login(token: str = Query(...), db: Session = Depends(get_db)):
    """扫码自动登录：验证 QR token 的 token_version，通过后颁发标准 access_token（不含 token_version claim）。"""
    payload = decode_access_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid QR token",
        )

    token_version_claim = payload.get("token_version")
    if token_version_claim is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid QR token",
        )

    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    if user.token_version != token_version_claim:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="QR token has been invalidated",
        )

    access_token = create_access_token(
        data={"sub": str(user.id), "role": user.role.value},
        expires_delta=timedelta(hours=settings.JWT_EXPIRY_HOURS),
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user.id,
        "role": user.role.value,
    }


class RecoverRequest(BaseModel):
    account_number: int
    checkin_phone: str


@router.post("/recover")
def recover(request: Request, body: RecoverRequest, db: Session = Depends(get_db)):
    """Self-service login recovery: judge provides account_number + checkin_phone to get a new QR token."""
    ip = request.client.host if request.client else "unknown"
    now = datetime.utcnow()

    # Prune old entries and check rate limit
    _recover_failures[ip] = [t for t in _recover_failures[ip] if now - t < _RECOVER_WINDOW]
    if len(_recover_failures[ip]) >= _RECOVER_MAX_FAILURES:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many attempts. Please try again in 10 minutes.",
        )

    user = (
        db.query(User)
        .filter(
            User.account_number == body.account_number,
            User.checkin_phone == body.checkin_phone.strip(),
        )
        .first()
    )

    if user is None:
        _recover_failures[ip].append(now)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Information does not match. Please try again.",
        )

    # Bump token_version to invalidate any previously issued QR tokens
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    db.refresh(user)

    qr_token = create_access_token(
        data={"sub": str(user.id), "role": user.role.value},
        token_version=user.token_version,
        expires_delta=timedelta(hours=settings.JWT_EXPIRY_HOURS),
    )

    return {
        "qr_url": f"/qr-login?token={qr_token}",
        "judge_name": user.name,
        "account_number": user.account_number,
    }
