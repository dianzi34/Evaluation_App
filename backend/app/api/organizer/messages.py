from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from pydantic import BaseModel

from app.api.dependencies import get_current_organizer
from app.core.database import get_db
from app.models.in_app_message import InAppMessage, MessageReceipt
from app.models.user import User, UserRole
from app.schemas.in_app_message import MessageCreate, OrganizerMessageSummary, ReceiptRow

router = APIRouter()


class BroadcastCreate(BaseModel):
    title: str
    content: str
    priority: str = "info"


@router.post("/messages/broadcast", status_code=status.HTTP_201_CREATED)
def broadcast_message(
    body: BroadcastCreate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """向所有当前在场 judge 广播消息。"""
    judges = (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.is_available_for_event.is_(True),
            User.judge_presence_status != "left",
        )
        .all()
    )
    if not judges:
        raise HTTPException(status_code=400, detail="No active judges to broadcast to")
    now = datetime.now(timezone.utc)
    msg = InAppMessage(
        title=body.title.strip(),
        content=body.content.strip(),
        priority=body.priority,
        target_role="judge",
        created_by=current_user.id,
    )
    db.add(msg)
    db.flush()
    for j in judges:
        db.add(MessageReceipt(message_id=msg.id, user_id=j.id, delivered_at=now))
    db.commit()
    return {"id": msg.id, "recipient_count": len(judges)}


@router.post("/messages", status_code=status.HTTP_201_CREATED)
def create_message(
    body: MessageCreate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Create a message and one receipt per recipient."""
    for uid in body.user_ids:
        u = db.query(User).filter(User.id == uid).first()
        if not u:
            raise HTTPException(status_code=400, detail=f"User id {uid} not found")
    now = datetime.now(timezone.utc)
    msg = InAppMessage(
        title=body.title.strip(),
        content=body.content,
        priority=body.priority,
        target_role=body.target_role,
        created_by=current_user.id,
    )
    db.add(msg)
    db.flush()
    for uid in body.user_ids:
        db.add(
            MessageReceipt(
                message_id=msg.id,
                user_id=uid,
                delivered_at=now,
            )
        )
    db.commit()
    db.refresh(msg)
    return {"id": msg.id, "recipient_count": len(body.user_ids)}


@router.get("/messages", response_model=list[OrganizerMessageSummary])
def list_messages(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    msgs = db.query(InAppMessage).order_by(InAppMessage.id.desc()).all()
    out: list[OrganizerMessageSummary] = []
    for m in msgs:
        rid = m.id
        total = (
            db.query(func.count(MessageReceipt.id))
            .filter(MessageReceipt.message_id == rid)
            .scalar()
            or 0
        )
        read_c = (
            db.query(func.count(MessageReceipt.id))
            .filter(MessageReceipt.message_id == rid, MessageReceipt.is_read.is_(True))
            .scalar()
            or 0
        )
        ack_c = (
            db.query(func.count(MessageReceipt.id))
            .filter(
                MessageReceipt.message_id == rid,
                MessageReceipt.is_acknowledged.is_(True),
            )
            .scalar()
            or 0
        )
        out.append(
            OrganizerMessageSummary(
                id=m.id,
                title=m.title,
                priority=m.priority,
                target_role=m.target_role,
                created_at=m.created_at,
                recipient_count=int(total),
                read_count=int(read_c),
                ack_count=int(ack_c),
            )
        )
    return out


@router.get("/messages/{message_id}/receipts", response_model=list[ReceiptRow])
def message_receipts(
    message_id: int,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    m = db.query(InAppMessage).filter(InAppMessage.id == message_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Message not found")
    rows = (
        db.query(MessageReceipt, User)
        .join(User, MessageReceipt.user_id == User.id)
        .filter(MessageReceipt.message_id == message_id)
        .order_by(MessageReceipt.id.asc())
        .all()
    )
    return [
        ReceiptRow(
            receipt_id=r.id,
            user_id=u.id,
            user_email=u.email,
            user_name=u.name,
            is_read=bool(r.is_read),
            read_at=r.read_at,
            is_acknowledged=bool(r.is_acknowledged),
            acknowledged_at=r.acknowledged_at,
        )
        for r, u in rows
    ]
