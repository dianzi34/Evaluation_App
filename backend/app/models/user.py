from sqlalchemy import Column, Integer, String, Boolean, DateTime, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from app.core.database import Base


class UserRole(str, enum.Enum):
    JUDGE = "judge"
    ORGANIZER = "organizer"


class JudgeType(str, enum.Enum):
    EXTERNAL = "external"
    STUDENT = "student"


class JudgeRole(str, enum.Enum):
    REGULAR = "regular"
    BACKUP = "backup"


class AccountStatus(str, enum.Enum):
    AVAILABLE = "available"
    STANDBY = "standby"
    ASSIGNED = "assigned"
    DISABLED = "disabled"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    name = Column(String, nullable=False)
    role = Column(Enum(UserRole, values_callable=lambda x: [e.value for e in x]), nullable=False)
    judge_type = Column(Enum(JudgeType, values_callable=lambda x: [e.value for e in x]), nullable=True)  # Only for judges: external or student
    is_active = Column(Boolean, default=True)
    is_available_for_event = Column(Boolean, default=False)  # Check-in: only such judges are included in generate_assignments
    judge_role = Column(String(20), nullable=True)
    account_status = Column(String(20), nullable=True)
    token_version = Column(Integer, nullable=False, default=0)
    checkin_phone = Column(String(50), nullable=True)
    checkin_personal_email = Column(String(255), nullable=True)
    # Set when judge checks in (public /judge flow or POST /judge/checkin). Used to break ties in auto-assign: earlier check-in gets posters first when workload is equal.
    checkin_at = Column(DateTime(timezone=True), nullable=True)
    # Pool account sequence (1..N) from externalJudge{N}@ / studentJudge{N}@; used for PRD round-robin poster groups.
    account_number = Column(Integer, nullable=True)
    judge_presence_status = Column(String(20), nullable=True)  # active | left (PRD judge status at event)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    evaluations = relationship("Evaluation", back_populates="judge")
    assignments = relationship("Assignment", back_populates="judge")

