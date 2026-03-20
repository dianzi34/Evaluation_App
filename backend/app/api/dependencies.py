import logging
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.user import User

logger = logging.getLogger(__name__)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def get_current_user(
    token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
    payload = decode_access_token(token)
    if payload is None:
        logger.warning("Auth failed: JWT decode returned None (wrong key/expired/malformed)")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id_raw = payload.get("sub")
    if user_id_raw is None:
        logger.warning("Auth failed: JWT payload has no 'sub'")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )
    try:
        user_id = int(user_id_raw)
    except (TypeError, ValueError):
        logger.warning("Auth failed: 'sub' not convertible to int: %r", user_id_raw)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication credentials",
        )
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        logger.warning("Auth failed: user not found for id=%s", user_id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    token_version_claim = payload.get("token_version")
    if token_version_claim is not None and token_version_claim != user.token_version:
        logger.warning("Auth failed: token_version mismatch for user_id=%s (token=%s, db=%s)", user_id, token_version_claim, user.token_version)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="QR token has been invalidated",
        )
    return user


def get_current_judge(
    current_user: User = Depends(get_current_user),
) -> User:
    if current_user.role.value != "judge":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not enough permissions",
        )
    return current_user


def get_current_organizer(
    current_user: User = Depends(get_current_user),
) -> User:
    if current_user.role.value != "organizer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not enough permissions",
        )
    return current_user

