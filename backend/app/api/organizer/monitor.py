"""Organizer live monitor: per-judge workload and pace (no buffer/special-case UI in frontend)."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from collections import defaultdict

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_organizer
from app.api.organizer.common import get_or_create_event_setting
from app.core.database import get_db
from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.poster import Poster
from app.models.user import JudgeType, User, UserRole
from app.schemas.organizer import AssignmentPhaseResponse

router = APIRouter()

MonitorStatus = Literal["not_arrived", "assigned", "slow"]

# LiveSim seed: ext backup account_number = 100 + i → 101..110; stu backup = 200 + i → 201..210
_BACKUP_EXT_MIN = 101
_BACKUP_STU_MIN = 201


def _email_lower(email: str | None) -> str:
    return (email or "").strip().lower()


def _is_gmail_judge(email: str | None) -> bool:
    return _email_lower(email).endswith("@gmail.com")


def _is_local_seed_judge(email: str | None) -> bool:
    """On-site pool (``@showcase.local``) and scale demo (``@livesim.local``) — same Monitor bucket (``*-P*``)."""
    e = _email_lower(email)
    return e.endswith("@showcase.local") or e.endswith("@livesim.local")


def _judge_display_id(j: User) -> str:
    """UI label: Gmail ``EJ-N`` / ``SJ-N``; local seed (showcase + livesim) ``EJ-PN`` / ``EJ-PBN`` (same rules)."""
    em = _email_lower(j.email)
    if j.judge_type == JudgeType.EXTERNAL:
        if _is_gmail_judge(j.email):
            m = re.search(r"external[jJ]udge(\d+)@", em)
            if m:
                return f"EJ-{int(m.group(1))}"
            if j.account_number is not None and j.account_number < _BACKUP_EXT_MIN:
                return f"EJ-{j.account_number}"
            return f"J-{j.id}"
        if _is_local_seed_judge(j.email):
            an = j.account_number
            if an is not None and an >= _BACKUP_EXT_MIN:
                return f"EJ-PB{an - 100}"
            if an is not None:
                return f"EJ-P{an}"
            m = re.search(r"livesim_ext_r_(\d+)@", em)
            if m:
                return f"EJ-P{int(m.group(1))}"
            m = re.search(r"livesim_ext_b_(\d+)@", em)
            if m:
                return f"EJ-PB{int(m.group(1))}"
            m = re.search(r"external[jJ]udge(\d+)@", em)
            if m:
                return f"EJ-P{int(m.group(1))}"
            return f"J-{j.id}"
        an = j.account_number
        if an is not None:
            if an >= _BACKUP_EXT_MIN:
                return f"EJ-B{an - 100}"
            return f"EJ-{an}"
        return f"J-{j.id}"
    if j.judge_type == JudgeType.STUDENT:
        if _is_gmail_judge(j.email):
            m = re.search(r"student[jJ]udge(\d+)@", em)
            if m:
                return f"SJ-{int(m.group(1))}"
            if j.account_number is not None and j.account_number < _BACKUP_STU_MIN:
                return f"SJ-{j.account_number}"
            return f"J-{j.id}"
        if _is_local_seed_judge(j.email):
            an = j.account_number
            if an is not None and an >= _BACKUP_STU_MIN:
                return f"SJ-PB{an - 200}"
            if an is not None:
                return f"SJ-P{an}"
            m = re.search(r"livesim_stu_r_(\d+)@", em)
            if m:
                return f"SJ-P{int(m.group(1))}"
            m = re.search(r"livesim_stu_b_(\d+)@", em)
            if m:
                return f"SJ-PB{int(m.group(1))}"
            m = re.search(r"student[jJ]udge(\d+)@", em)
            if m:
                return f"SJ-P{int(m.group(1))}"
            return f"J-{j.id}"
        an = j.account_number
        if an is not None:
            if an >= _BACKUP_STU_MIN:
                return f"SJ-B{an - 200}"
            return f"SJ-{an}"
        return f"J-{j.id}"
    return f"J-{j.id}"


def _monitor_judge_sort_key(j: User) -> tuple:
    """Gmail first; then all local seed (showcase + livesim together); then any other domain."""
    em = _email_lower(j.email)
    if em.endswith("@gmail.com"):
        tier = 0
    elif em.endswith("@showcase.local") or em.endswith("@livesim.local"):
        tier = 1
    else:
        tier = 2
    ext_first = 0 if j.judge_type == JudgeType.EXTERNAL else 1
    return (tier, ext_first, j.id)


def _judge_display_id_map(judges: list[User]) -> dict[int, str]:
    return {j.id: _judge_display_id(j) for j in judges}


def _checked_in_pool_count(db: Session, slot: Literal["external", "student"]) -> int:
    jt = JudgeType.EXTERNAL if slot == "external" else JudgeType.STUDENT
    return (
        db.query(func.count(User.id))
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == jt,
            User.account_status == "assigned",
            User.is_available_for_event.is_(True),
            or_(User.judge_role == "regular", User.judge_role.is_(None)),
        )
        .scalar()
        or 0
    )


@router.get("/monitor/assignment-phase", response_model=AssignmentPhaseResponse)
def get_assignment_phase(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
) -> AssignmentPhaseResponse:
    """Stage 1 vs 2 from ``phase2_triggered_at``; suggest Phase 2 from arrival rates vs ``arrival_threshold``."""
    es = get_or_create_event_setting(db)
    total_posters = db.query(Poster).count()
    p2 = es.phase2_triggered_at
    phase: Literal[1, 2] = 2 if p2 is not None else 1

    ce_display = es.confirmed_external if es.confirmed_external is not None else 1
    cs_display = es.confirmed_student if es.confirmed_student is not None else 1
    ce = max(1, ce_display)
    cs = max(1, cs_display)
    thr = float(es.arrival_threshold) if es.arrival_threshold is not None else 0.8

    n_e = _checked_in_pool_count(db, "external")
    n_s = _checked_in_pool_count(db, "student")
    re = round(n_e / ce, 4)
    rs = round(n_s / cs, 4)

    suggest = False
    reason = ""

    if phase == 2:
        reason = f"Phase 2 already started ({p2.isoformat() if p2 else ''})."
    elif total_posters <= 0:
        reason = "Add posters before running Phase 2."
    elif n_e < 1 or n_s < 1:
        reason = "Wait until at least one external and one student judge have checked in."
    elif re < thr or rs < thr:
        reason = (
            f"Arrival below threshold ({thr:.0%}): external {re:.0%} "
            f"({n_e}/{ce} confirmed), student {rs:.0%} ({n_s}/{cs}). "
            "Phase 1 runs per check-in; trigger Phase 2 when most expected judges are here."
        )
    else:
        suggest = True
        reason = (
            f"Checked-in pool meets arrival threshold ({thr:.0%}) for both types "
            f"(external {re:.0%}, student {rs:.0%}). Good time to run Phase 2 gap pass."
        )

    return AssignmentPhaseResponse(
        assignment_phase=phase,
        phase2_triggered_at=p2,
        suggest_trigger_phase2=suggest,
        suggest_reason=reason,
        checked_in_external=n_e,
        checked_in_student=n_s,
        confirmed_external=ce_display,
        confirmed_student=cs_display,
        rate_external=re,
        rate_student=rs,
        arrival_threshold=thr,
    )


@router.get("/monitor/coverage")
def get_monitor_coverage(
    category: str | None = Query(None, description="Filter posters by category (same semantics as GET /organizer/progress)"),
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Aggregate monitor/coverage payload in one request (replaces four parallel GETs for Live/Coverage pages)."""
    pq = db.query(Poster)
    if category is not None:
        pq = pq.filter(Poster.category == category)
    posters_orm = pq.order_by(Poster.id.asc()).all()
    poster_ids = [p.id for p in posters_orm]
    poster_id_set = set(poster_ids)

    total_posters = db.query(func.count(Poster.id)).scalar() or 0
    assignments_made = db.query(func.count(Assignment.id)).scalar() or 0

    assign_by_poster: dict[int, tuple[int, int, int]] = {}
    if poster_id_set:
        slot_agg = (
            db.query(
                Assignment.poster_id,
                func.count(Assignment.id).label("n_all"),
                func.coalesce(
                    func.sum(case((Assignment.slot_type == "external", 1), else_=0)),
                    0,
                ).label("n_ej"),
                func.coalesce(
                    func.sum(case((Assignment.slot_type == "student", 1), else_=0)),
                    0,
                ).label("n_sj"),
            )
            .filter(Assignment.poster_id.in_(poster_id_set))
            .group_by(Assignment.poster_id)
            .all()
        )
        for pid, n_all, n_ej, n_sj in slot_agg:
            assign_by_poster[int(pid)] = (int(n_all), int(n_ej), int(n_sj))

    submitted_by_poster: dict[int, int] = {}
    if poster_id_set:
        for pid, cnt in (
            db.query(Evaluation.poster_id, func.count(Evaluation.id))
            .filter(
                Evaluation.poster_id.in_(poster_id_set),
                Evaluation.submitted_at.isnot(None),
            )
            .group_by(Evaluation.poster_id)
            .all()
        ):
            submitted_by_poster[int(pid)] = int(cnt)

    judge_ids_by_poster: dict[int, list[int]] = defaultdict(list)
    submitted_pairs: set[tuple[int, int]] = set()
    if poster_id_set:
        for pid, jid in (
            db.query(Assignment.poster_id, Assignment.judge_id)
            .filter(Assignment.poster_id.in_(poster_id_set))
            .order_by(Assignment.poster_id.asc(), Assignment.judge_id.asc())
            .all()
        ):
            judge_ids_by_poster[int(pid)].append(int(jid))
        for pid, jid in (
            db.query(Evaluation.poster_id, Evaluation.judge_id)
            .filter(
                Evaluation.poster_id.in_(poster_id_set),
                Evaluation.submitted_at.isnot(None),
            )
            .all()
        ):
            submitted_pairs.add((int(pid), int(jid)))

    judge_assign_totals: dict[int, int] = {}
    for jid, cnt in db.query(Assignment.judge_id, func.count(Assignment.id)).group_by(Assignment.judge_id).all():
        judge_assign_totals[int(jid)] = int(cnt)

    judges_orm = (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type.in_((JudgeType.EXTERNAL, JudgeType.STUDENT)),
        )
        .all()
    )
    judges_ordered = sorted(judges_orm, key=_monitor_judge_sort_key)

    judge_display_map = _judge_display_id_map(judges_orm)

    posters_out: list[dict[str, Any]] = []
    complete_posters = 0
    for p in posters_orm:
        n_all, n_ej, n_sj = assign_by_poster.get(p.id, (0, 0, 0))
        sub_n = submitted_by_poster.get(p.id, 0)
        is_green = sub_n == n_all and n_all > 0
        if is_green:
            complete_posters += 1
        cat_str = p.category.value if hasattr(p.category, "value") else str(p.category)
        ej_t = int(p.external_slots) if p.external_slots is not None else 3
        sj_t = int(p.student_slots) if p.student_slots is not None else 2
        jids = sorted(set(judge_ids_by_poster.get(p.id, [])))
        judge_slots = [
            {
                "display_id": judge_display_map.get(jid, f"J-{jid}"),
                "submitted": (p.id, jid) in submitted_pairs,
            }
            for jid in jids
        ]
        posters_out.append(
            {
                "poster_id": p.id,
                "title": p.title,
                "category": cat_str,
                "ej_filled": n_ej,
                "sj_filled": n_sj,
                "ej_target": ej_t,
                "sj_target": sj_t,
                "status": "complete" if is_green else "empty",
                "assigned_judges": n_all,
                "submitted_count": sub_n,
                "assigned_judge_ids": jids,
                "judge_slots": judge_slots,
            }
        )

    es = get_or_create_event_setting(db)
    pool_ext = (
        db.query(func.count(User.id))
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == JudgeType.EXTERNAL,
            User.is_active.is_(True),
        )
        .scalar()
        or 0
    )
    pool_stu = (
        db.query(func.count(User.id))
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == JudgeType.STUDENT,
            User.is_active.is_(True),
        )
        .scalar()
        or 0
    )

    judge_display = _judge_display_id_map(judges_ordered)
    judges_out: list[dict[str, Any]] = []
    checked_in_external = 0
    checked_in_student = 0
    for j in judges_ordered:
        jt = j.judge_type.value if j.judge_type and hasattr(j.judge_type, "value") else str(j.judge_type)
        if jt == "external":
            checked_in_external += 1 if j.is_available_for_event else 0
        elif jt == "student":
            checked_in_student += 1 if j.is_available_for_event else 0
        judges_out.append(
            {
                "id": j.id,
                "display_id": judge_display.get(j.id, f"J-{j.id}"),
                "judge_type": jt,
                "name": j.name,
                "assigned_count": judge_assign_totals.get(j.id, 0),
                "submitted_count": None,
                "draft_count": None,
                "is_available_for_event": bool(j.is_available_for_event),
                "account_status": j.account_status,
                "avg_speed_mins": None,
                "at_risk": None,
            }
        )

    return {
        "posters": posters_out,
        "judges": judges_out,
        "summary": {
            "total_posters": total_posters,
            "complete_posters": complete_posters,
            "checked_in_external": checked_in_external,
            "checked_in_student": checked_in_student,
            "assignment_slots_total": assignments_made,
            "confirmed_external": es.confirmed_external,
            "confirmed_student": es.confirmed_student,
            "pool_external_judges": int(pool_ext),
            "pool_student_judges": int(pool_stu),
        },
        "gap_pool_count": 0,
        "source_meta": {
            "mode": "backend_coverage",
            "endpoints_used": ["GET /api/organizer/monitor/coverage"],
            "limitations": [
                "gap_pool_count not exposed here yet (0).",
                "Per-judge submitted_count/draft_count/avg_speed_mins/at_risk remain null (use GET /organizer/monitor/judges).",
                "confirmed_* = event_settings (pre-event plan); pool_* = active judge rows by type (incl. backup accounts).",
            ],
        },
    }


# Heuristics for "slow" (need attention). Tune if too noisy in the field.
_MIN_CHECKED_IN_BEFORE_SLOW_MIN = 25.0
_IDLE_NO_SUBMIT_MIN = 30.0
_IDLE_AFTER_LAST_SUBMIT_MIN = 40.0


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@router.get("/monitor/judges")
def get_monitor_judges(
    current_user: User = Depends(get_current_organizer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Per-judge assigned vs submitted counts, pace hints, and monitor status.

    Status (mutually exclusive for UI bucketing):
    - ``not_arrived``: not checked in for the event (``is_available_for_event`` false).
    - ``slow``: checked in, has pending assigned work, and idle / behind heuristic.
    - ``assigned``: checked in and not ``slow`` (includes judges with 0 assignments or all done).

    Backup pool accounts are the same as regular judges in the data model; no separate buffer state.

    ``display_id``: Gmail ``EJ-N`` / ``SJ-N``; local seed (``@showcase.local`` and ``@livesim.local``) share ``EJ-P*`` / ``SJ-P*`` (+ ``PB`` for backup ranges).
    Rows are ordered: Gmail, then local seed (showcase + livesim interleaved by id within type), then other domains.
    """
    judges = (
        db.query(User)
        .filter(User.role == UserRole.JUDGE, User.judge_type.isnot(None))
        .all()
    )
    judges = sorted(judges, key=_monitor_judge_sort_key)
    judge_display = _judge_display_id_map(judges)

    assignments = db.query(Assignment).all()
    assign_by_judge: dict[int, list[Assignment]] = {}
    for a in assignments:
        assign_by_judge.setdefault(a.judge_id, []).append(a)

    all_evals = db.query(Evaluation).all()
    ev_by_pair: dict[tuple[int, int], Evaluation] = {}
    for ev in all_evals:
        ev_by_pair[(ev.poster_id, ev.judge_id)] = ev

    last_submit_by_judge: dict[int, datetime | None] = {}
    for ev in all_evals:
        if ev.submitted_at is None:
            continue
        ts = ev.last_submitted_at or ev.submitted_at
        if ts is None:
            continue
        ts_utc = _ensure_utc(ts)
        if ts_utc is None:
            continue
        cur = last_submit_by_judge.get(ev.judge_id)
        if cur is None or ts_utc > cur:
            last_submit_by_judge[ev.judge_id] = ts_utc

    _min_dt = datetime(1970, 1, 1, tzinfo=timezone.utc)
    now = _utcnow()
    rows: list[dict[str, Any]] = []

    for j in judges:
        jt = j.judge_type.value if j.judge_type and hasattr(j.judge_type, "value") else str(j.judge_type)
        j_assign = assign_by_judge.get(j.id, [])
        j_assign_sorted = sorted(j_assign, key=lambda a: ((a.created_at or _min_dt), a.id))
        assigned_count = len(j_assign)

        done_count = 0
        pace_samples_min: list[float] = []
        slot_states: list[str] = []
        for a in j_assign_sorted:
            ev = ev_by_pair.get((a.poster_id, j.id))
            if ev is not None and ev.submitted_at is not None:
                done_count += 1
                slot_states.append("submitted")
                if a.created_at is not None and ev.first_submitted_at is not None:
                    delta = ev.first_submitted_at - a.created_at
                    pace_samples_min.append(delta.total_seconds() / 60.0)
            else:
                slot_states.append("in_progress")

        pending_count = max(0, assigned_count - done_count)
        avg_minutes_per_score: float | None = None
        if pace_samples_min:
            avg_minutes_per_score = round(sum(pace_samples_min) / len(pace_samples_min), 1)

        last_sub = last_submit_by_judge.get(j.id)
        minutes_since_last_submit: float | None = None
        if last_sub is not None:
            minutes_since_last_submit = round((now - last_sub).total_seconds() / 60.0, 1)

        checked_in = bool(j.is_available_for_event)
        checkin_at = _ensure_utc(j.checkin_at)

        status: MonitorStatus
        if not checked_in:
            status = "not_arrived"
        else:
            is_slow = False
            if pending_count > 0 and checkin_at is not None:
                elapsed_min = (now - checkin_at).total_seconds() / 60.0
                if elapsed_min >= _MIN_CHECKED_IN_BEFORE_SLOW_MIN:
                    if last_sub is None:
                        if elapsed_min >= _IDLE_NO_SUBMIT_MIN:
                            is_slow = True
                    else:
                        idle_after = (now - last_sub).total_seconds() / 60.0
                        if idle_after >= _IDLE_AFTER_LAST_SUBMIT_MIN:
                            is_slow = True
            status = "slow" if is_slow else "assigned"

        progress_pct = int(round(100.0 * done_count / assigned_count)) if assigned_count else 0

        rows.append(
            {
                "id": j.id,
                "display_id": judge_display.get(j.id, f"J-{j.id}"),
                "name": j.name,
                "email": j.email,
                "judge_type": jt,
                "judge_role": j.judge_role,
                "assigned_count": assigned_count,
                "done_count": done_count,
                "pending_count": pending_count,
                "checked_in": checked_in,
                "checkin_at": checkin_at.isoformat() if checkin_at else None,
                "status": status,
                "avg_minutes_per_score": avg_minutes_per_score,
                "minutes_since_last_submit": minutes_since_last_submit,
                "slot_states": slot_states,
                "progress_pct": progress_pct,
            }
        )

    max_assigned = max((len(assign_by_judge.get(j.id, [])) for j in judges), default=0)
    slot_columns = max(8, max_assigned)
    for r in rows:
        states: list[str] = list(r["slot_states"])
        while len(states) < slot_columns:
            states.append("not_started")
        r["slot_states"] = states

    return {
        "judges": rows,
        "meta": {
            "slot_columns": slot_columns,
            "slow_heuristics_minutes": {
                "min_checked_in_before_slow": _MIN_CHECKED_IN_BEFORE_SLOW_MIN,
                "idle_no_submit": _IDLE_NO_SUBMIT_MIN,
                "idle_after_last_submit": _IDLE_AFTER_LAST_SUBMIT_MIN,
            },
            "note": "Backup accounts are regular judge rows; no separate buffer activation in live monitor.",
        },
    }
