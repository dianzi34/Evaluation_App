from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class MessageCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    content: str = Field(..., min_length=1)
    priority: Literal["info", "urgent"]
    user_ids: List[int] = Field(..., min_length=1)
    target_role: Optional[Literal["judge", "organizer"]] = None


class OrganizerMessageSummary(BaseModel):
    id: int
    title: str
    priority: str
    target_role: Optional[str]
    created_at: datetime | None
    recipient_count: int
    read_count: int
    ack_count: int


class ReceiptRow(BaseModel):
    receipt_id: int
    user_id: int
    user_email: str | None
    user_name: str | None
    is_read: bool
    read_at: datetime | None
    is_acknowledged: bool
    acknowledged_at: datetime | None


class JudgeMessageItem(BaseModel):
    receipt_id: int
    message_id: int
    title: str
    content: str
    priority: str
    is_read: bool
    is_acknowledged: bool
    created_at: datetime | None

    class Config:
        from_attributes = True
