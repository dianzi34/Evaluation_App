import logging
import traceback
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from app.api.dependencies import get_current_organizer
from app.api.organizer.common import get_or_create_event_setting
from app.api.organizer.schemas import ActivitySettingsPatch, DegradePostersBody
from app.core.database import get_db
from app.models.gap_pool import GapPool
from app.models.poster import Poster
from app.models.user import User, UserRole, JudgeType
from app.services import prd_allocation as prd_alloc
from app.schemas.organizer import EvaluationWindowResponse, EvaluationWindowUpdate, LiveSessionResponse

router = APIRouter()

LIVE_SESSION_DURATION = timedelta(hours=3)
LIVE_SESSION_DURATION_SEC = int(LIVE_SESSION_DURATION.total_seconds())


def _start_time_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _live_session_payload(es, *, unchanged: bool = False) -> LiveSessionResponse:
    now = datetime.now(timezone.utc)
    started = _start_time_utc(es.start_time)
    if started is None:
        return LiveSessionResponse(
            started_at=None,
            ends_at=None,
            duration_seconds=LIVE_SESSION_DURATION_SEC,
            phase="idle",
            unchanged=unchanged,
        )
    ends = started + LIVE_SESSION_DURATION
    phase = "running" if now < ends else "ended"
    return LiveSessionResponse(
        started_at=started,
        ends_at=ends,
        duration_seconds=LIVE_SESSION_DURATION_SEC,
        phase=phase,
        unchanged=unchanged,
    )


@router.get("/settings/live-session", response_model=LiveSessionResponse)
def get_live_session(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Live Monitor clock: started_at + 3h = ends_at (uses event_settings.start_time)."""
    es = get_or_create_event_setting(db)
    return _live_session_payload(es)


@router.post("/settings/live-session/start", response_model=LiveSessionResponse)
def start_live_session(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Begin or restart the 3h window. No-op if a session is currently running (before ends_at)."""
    es = get_or_create_event_setting(db)
    now = datetime.now(timezone.utc)
    started = _start_time_utc(es.start_time)
    if started is not None:
        ends = started + LIVE_SESSION_DURATION
        if now < ends:
            return _live_session_payload(es, unchanged=True)

    es.start_time = now
    db.commit()
    db.refresh(es)
    return _live_session_payload(es, unchanged=False)


@router.post("/settings/live-session/reset", response_model=LiveSessionResponse)
def reset_live_session(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Clear the clock (e.g. dry run). Does not affect scoring window or Phase 2."""
    es = get_or_create_event_setting(db)
    es.start_time = None
    db.commit()
    db.refresh(es)
    return _live_session_payload(es)


@router.get("/settings/evaluation-window", response_model=EvaluationWindowResponse)
def get_evaluation_window(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Get scoring window open/closed. When closed, judges cannot draft/submit/resubmit."""
    row = get_or_create_event_setting(db)
    return EvaluationWindowResponse(evaluation_open=row.evaluation_open)


@router.patch("/settings/evaluation-window", response_model=EvaluationWindowResponse)
def update_evaluation_window(
    body: EvaluationWindowUpdate,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Open or close the scoring window."""
    row = get_or_create_event_setting(db)
    row.evaluation_open = body.evaluation_open
    db.commit()
    db.refresh(row)
    return EvaluationWindowResponse(evaluation_open=row.evaluation_open)


@router.post("/settings/close-evaluation", response_model=EvaluationWindowResponse)
def close_evaluation(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Close scoring window (same as PATCH evaluation_open=false)."""
    row = get_or_create_event_setting(db)
    row.evaluation_open = False
    db.commit()
    db.refresh(row)
    return EvaluationWindowResponse(evaluation_open=row.evaluation_open)


@router.patch("/settings/activity")
def patch_activity_settings(
    body: ActivitySettingsPatch,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Update PRD activity parameters and recompute initial_tasks_* / max_load_*."""
    es = get_or_create_event_setting(db)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(es, k, v)
    total = es.total_posters if es.total_posters is not None else db.query(Poster).count()
    es.total_posters = total
    prd_alloc.sync_computed_activity_fields(es, total)
    db.commit()
    db.refresh(es)
    return {
        "total_posters": total,
        "confirmed_external": es.confirmed_external,
        "confirmed_student": es.confirmed_student,
        "target_external_per_poster": es.target_external_per_poster,
        "target_student_per_poster": es.target_student_per_poster,
        "arrival_buffer": es.arrival_buffer,
        "arrival_threshold": es.arrival_threshold,
        "initial_tasks_external": es.initial_tasks_external,
        "initial_tasks_student": es.initial_tasks_student,
        "max_load_external": es.max_load_external,
        "max_load_student": es.max_load_student,
        "min_external_per_poster": es.min_external_per_poster,
        "min_student_per_poster": es.min_student_per_poster,
        "degraded_mode": es.degraded_mode,
        "phase2_triggered_at": es.phase2_triggered_at.isoformat() if es.phase2_triggered_at else None,
    }


@router.post("/phase2/trigger")
def trigger_phase2(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Phase2: build gap pool from slot deficits, optionally reserve fraction, fill incrementally."""
    try:
        es = get_or_create_event_setting(db)
        total = db.query(Poster).count()
        if es.initial_tasks_external is None or es.initial_tasks_student is None:
            prd_alloc.sync_computed_activity_fields(es, total)

        now = datetime.now(timezone.utc)
        already = es.phase2_triggered_at is not None
        reserved_n = 0
        if not already:
            es.phase2_triggered_at = now

        # Always rebuild gap pool from current deficits (idempotent: existing gap
        # rows are counted so no duplicates). Flush so the new rows are visible to
        # apply_reserved_fraction and fill_free_gaps_loop within the same session.
        gaps_inserted = prd_alloc.build_gap_pool_from_deficits(db)
        db.flush()

        if not already:
            reserved_n = prd_alloc.apply_reserved_fraction(db, es)

        # Release any reserved gaps left from a previous run
        db.query(GapPool).filter(GapPool.status == "reserved").update(
            {"status": "free"}, synchronize_session="evaluate"
        )
        db.flush()
        filled = prd_alloc.fill_free_gaps_loop(db, es)
        suggest = prd_alloc.suggest_degrade_external(es, total)
        db.commit()
        db.refresh(es)
        return {
            "already_triggered": already,
            "phase2_triggered_at": es.phase2_triggered_at.isoformat()
            if es.phase2_triggered_at
            else None,
            "gaps_inserted_this_call": gaps_inserted,
            "reserved_marked": reserved_n,
            "assignments_filled_from_gaps": filled,
            "suggest_degrade": suggest,
        }
    except Exception as exc:
        db.rollback()
        logger.error("trigger_phase2 failed: %s\n%s", exc, traceback.format_exc())
        raise HTTPException(status_code=500, detail=f"Phase2 trigger error: {exc}")


@router.post("/degrade")
def degrade_external_slots(
    body: DegradePostersBody,
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Set external_slots on all posters (e.g. 3→2) and mark degraded_mode."""
    db.query(Poster).update(
        {Poster.external_slots: body.external_slots}, synchronize_session=False
    )
    es = get_or_create_event_setting(db)
    es.degraded_mode = True
    db.commit()
    return {"external_slots": body.external_slots, "degraded_mode": True}


@router.post("/gap-pool/release-reserved")
def release_reserved_gaps(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Turn reserved gap rows into free and run incremental fill."""
    es = get_or_create_event_setting(db)
    n = (
        db.query(GapPool)
        .filter(GapPool.status == "reserved")
        .update({"status": "free"}, synchronize_session=False)
    )
    filled = prd_alloc.fill_free_gaps_loop(db, es)
    db.commit()
    return {"released": n, "assignments_filled_from_gaps": filled}


@router.get("/coverage")
def get_slot_coverage(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Per-poster external/student slot fill vs caps."""
    posters = db.query(Poster).order_by(Poster.id.asc()).all()
    out = []
    for p in posters:
        ext_have = prd_alloc.count_assigned_for_slot(db, p.id, "external")
        stu_have = prd_alloc.count_assigned_for_slot(db, p.id, "student")
        out.append(
            {
                "poster_id": p.id,
                "title": p.title,
                "external_assigned": ext_have,
                "external_slots": p.external_slots,
                "student_assigned": stu_have,
                "student_slots": p.student_slots,
            }
        )
    return out


@router.get("/arrival-rate")
def get_arrival_rate(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
):
    """Confirmed vs actually assigned pool judges (check-in) by type."""
    es = get_or_create_event_setting(db)
    ce = es.confirmed_external or 1
    cs = es.confirmed_student or 1
    actual_e = (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == JudgeType.EXTERNAL,
            User.account_status == "assigned",
        )
        .count()
    )
    actual_s = (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == JudgeType.STUDENT,
            User.account_status == "assigned",
        )
        .count()
    )
    return {
        "confirmed_external": es.confirmed_external,
        "confirmed_student": es.confirmed_student,
        "actual_external_assigned": actual_e,
        "actual_student_assigned": actual_s,
        "rate_external": actual_e / ce,
        "rate_student": actual_s / cs,
    }
