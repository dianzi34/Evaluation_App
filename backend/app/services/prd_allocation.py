"""PRD dynamic allocation helpers (Phase1 range, Phase2 gap pool, incremental fill).

Slot filling and scoring buckets use ``judge_type`` (external / student) only; pool check-in users are
``judge_role=regular``.
"""

from __future__ import annotations

import math
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.event_setting import EventSetting
from app.models.gap_pool import GapPool
from app.models.poster import Poster
from app.models.user import User, UserRole, JudgeType


def count_assigned_for_slot(db: Session, poster_id: int, slot_type: str) -> int:
    return (
        db.query(func.count(Assignment.id))
        .filter(Assignment.poster_id == poster_id, Assignment.slot_type == slot_type)
        .scalar()
        or 0
    )


def poster_slot_cap(poster: Poster, slot_type: str) -> int:
    if slot_type == "external":
        return poster.external_slots
    if slot_type == "student":
        return poster.student_slots
    return 0


def ordered_poster_ids(db: Session) -> list[int]:
    rows = db.query(Poster.id).order_by(Poster.id.asc()).all()
    return [r[0] for r in rows]


def compute_initial_tasks(total_posters: int, target_per_poster: int, confirmed: int) -> int:
    if confirmed <= 0:
        return max(1, target_per_poster)
    return max(1, (total_posters * target_per_poster) // confirmed)


def compute_max_load(
    total_posters: int,
    target_per_poster: int,
    confirmed: int,
    arrival_buffer: float,
    initial_tasks: int,
) -> int:
    if confirmed <= 0 or arrival_buffer <= 0:
        return max(initial_tasks, 1)
    raw = math.ceil(total_posters * target_per_poster / (confirmed * arrival_buffer))
    return max(raw, initial_tasks)


def sync_computed_activity_fields(es: EventSetting, total_posters: int) -> None:
    """Fill initial_tasks_* and max_load_* from targets / confirmed / buffers."""
    te = es.target_external_per_poster or 5
    ts = es.target_student_per_poster or 2
    ce = es.confirmed_external or 1
    cs = es.confirmed_student or 1
    buf = es.arrival_buffer if es.arrival_buffer is not None else 0.9

    ie = compute_initial_tasks(total_posters, te, ce)
    is_ = compute_initial_tasks(total_posters, ts, cs)
    me = compute_max_load(total_posters, te, ce, buf, ie)
    ms = compute_max_load(total_posters, ts, cs, buf, is_)
    es.initial_tasks_external = ie
    es.initial_tasks_student = is_
    es.max_load_external = me
    es.max_load_student = ms


def phase1_assign_for_judge(db: Session, user: User, es: EventSetting) -> int:
    """Create Phase1 assignments for pool judge after check-in. Returns number of new rows."""
    if es.phase2_triggered_at is not None:
        return 0
    if user.account_number is None or user.judge_type is None:
        return 0
    jt = user.judge_type.value if hasattr(user.judge_type, "value") else str(user.judge_type)
    initial = es.initial_tasks_external if jt == "external" else es.initial_tasks_student
    if initial is None or initial < 1:
        return 0

    ordered_ids = ordered_poster_ids(db)
    total = len(ordered_ids)
    if total == 0:
        return 0

    start_idx = ((user.account_number - 1) * initial) % total
    primary = ordered_ids[start_idx : start_idx + initial]
    needed = initial - len(primary)
    if needed > 0:
        target_ids = primary + ordered_ids[:needed]
    else:
        target_ids = primary

    created = 0
    for pid in target_ids:
        poster = db.query(Poster).filter(Poster.id == pid).first()
        if not poster:
            continue
        cap = poster_slot_cap(poster, jt)
        if count_assigned_for_slot(db, pid, jt) >= cap:
            continue
        exists = (
            db.query(Assignment)
            .filter(Assignment.poster_id == pid, Assignment.judge_id == user.id)
            .first()
        )
        if exists:
            continue
        db.add(
            Assignment(
                poster_id=pid,
                judge_id=user.id,
                slot_type=jt,
                assignment_type="auto",
                is_confirmed=False,
            )
        )
        gap_row = db.query(GapPool).filter(
            GapPool.poster_id == pid,
            GapPool.slot_type == jt,
        ).first()
        if gap_row:
            db.delete(gap_row)
        created += 1
    return created


def _submitted_eval_count(db: Session, judge_id: int) -> int:
    return (
        db.query(func.count(Evaluation.id))
        .filter(Evaluation.judge_id == judge_id, Evaluation.first_submitted_at.isnot(None))
        .scalar()
        or 0
    )


def _assigned_count(db: Session, judge_id: int) -> int:
    return db.query(func.count(Assignment.id)).filter(Assignment.judge_id == judge_id).scalar() or 0


def _active_unsubmitted(db: Session, judge_id: int) -> int:
    return _assigned_count(db, judge_id) - _submitted_eval_count(db, judge_id)


def _max_load_for_judge(es: EventSetting, slot_type: str) -> int:
    if slot_type == "external":
        return es.max_load_external or 9999
    return es.max_load_student or 9999


def judge_priority_key(db: Session, judge: User, es: EventSetting) -> tuple:
    jt = judge.judge_type.value if judge.judge_type else ""
    max_l = _max_load_for_judge(es, jt)
    ac = _assigned_count(db, judge.id)
    active = _active_unsubmitted(db, judge.id)
    prefer_small_active = 0 if active < 2 else 1
    if ac >= max_l:
        return (99, 999999, judge.id)
    return (prefer_small_active, ac, judge.id)


def eligible_judges_for_gap(db: Session, slot_type: str) -> list[User]:
    """Checked-in pool judges only (regular); buckets by ``judge_type`` match ``slot_type``."""
    jt = JudgeType.EXTERNAL if slot_type == "external" else JudgeType.STUDENT
    return (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == jt,
            User.account_status == "assigned",
            User.is_available_for_event.is_(True),
            User.judge_role == "regular",
        )
        .filter(
            (User.judge_presence_status.is_(None)) | (User.judge_presence_status == "active")
        )
        .all()
    )


def _try_assign_specific_gap(db: Session, es: EventSetting, gap: GapPool) -> bool | None:
    """Try to assign a specific gap row.

    Returns True if assigned, False if no judge is available right now,
    None if the gap was invalid and deleted (caller should not count it as stuck).
    """
    phase2_at = es.phase2_triggered_at
    slot_type = gap.slot_type

    poster = db.query(Poster).filter(Poster.id == gap.poster_id).first()
    if not poster:
        db.delete(gap)
        db.flush()
        return None
    if count_assigned_for_slot(db, gap.poster_id, slot_type) >= poster_slot_cap(poster, slot_type):
        db.delete(gap)
        db.flush()
        return None

    judges = eligible_judges_for_gap(db, slot_type)
    judges.sort(key=lambda j: judge_priority_key(db, j, es))

    for j in judges:
        if gap.status == "reserved" and phase2_at is not None:
            if j.checkin_at is None or j.checkin_at <= phase2_at:
                continue
        max_l = _max_load_for_judge(es, slot_type)
        if _assigned_count(db, j.id) >= max_l:
            continue
        dup = (
            db.query(Assignment)
            .filter(Assignment.poster_id == gap.poster_id, Assignment.judge_id == j.id)
            .first()
        )
        if dup:
            continue
        db.add(
            Assignment(
                poster_id=gap.poster_id,
                judge_id=j.id,
                slot_type=slot_type,
                assignment_type="auto",
                is_confirmed=False,
            )
        )
        db.delete(gap)
        db.flush()
        return True

    return False


def try_assign_one_gap(db: Session, es: EventSetting) -> bool:
    """Assign one gap item to the best-fit judge. Returns True if an assignment was made."""
    while True:
        gap = (
            db.query(GapPool)
            .order_by(
                case((GapPool.status == "free", 0), else_=1),
                GapPool.id.asc(),
            )
            .first()
        )
        if gap is None:
            return False
        result = _try_assign_specific_gap(db, es, gap)
        if result is True:
            return True
        if result is False:
            return False
        # result is None: gap was invalid and deleted, try next


def fill_free_gaps_loop(db: Session, es: EventSetting, max_rounds: int = 5000) -> int:
    """Repeatedly assign gaps until none remain or all remaining are unassignable.

    Tracks stuck gap IDs to skip past unassignable gaps rather than stopping at
    the first one. Clears the stuck set after each successful assignment so that
    previously blocked gaps are retried when judge capacity changes.
    """
    n = 0
    stuck_gap_ids: set[int] = set()
    for _ in range(max_rounds):
        q = db.query(GapPool).order_by(
            case((GapPool.status == "free", 0), else_=1),
            GapPool.id.asc(),
        )
        if stuck_gap_ids:
            q = q.filter(GapPool.id.notin_(stuck_gap_ids))
        gap = q.first()
        if gap is None:
            break
        result = _try_assign_specific_gap(db, es, gap)
        if result is True:
            n += 1
            stuck_gap_ids.clear()
        elif result is False:
            stuck_gap_ids.add(gap.id)
        # result is None: gap deleted as invalid, don't add to stuck
    return n


def build_gap_pool_from_deficits(db: Session) -> int:
    """Insert GapPool rows for poster slot deficits.

    Idempotent: counts existing gap rows per poster/slot so repeated calls
    never over-insert. Returns number of rows inserted this call.
    """
    inserted = 0
    posters = db.query(Poster).order_by(Poster.id.asc()).all()
    for p in posters:
        for slot_type, cap in [("external", p.external_slots), ("student", p.student_slots)]:
            filled = count_assigned_for_slot(db, p.id, slot_type)
            in_pool = (
                db.query(func.count(GapPool.id))
                .filter(GapPool.poster_id == p.id, GapPool.slot_type == slot_type)
                .scalar()
                or 0
            )
            need = cap - filled - in_pool
            for _ in range(max(0, need)):
                db.add(
                    GapPool(
                        poster_id=p.id,
                        slot_type=slot_type,
                        status="free",
                        reason="phase2_trigger",
                    )
                )
                inserted += 1
    return inserted


def apply_reserved_fraction(db: Session, es: EventSetting) -> int:
    """Mark a fraction of free gap rows as reserved by arrival rate (first Phase2 only)."""
    ce = es.confirmed_external or 1
    actual_ext = (
        db.query(func.count(User.id))
        .filter(
            User.role == UserRole.JUDGE,
            User.judge_type == JudgeType.EXTERNAL,
            User.account_status == "assigned",
        )
        .scalar()
        or 0
    )
    rate = actual_ext / ce if ce else 1.0
    thr = es.arrival_threshold if es.arrival_threshold is not None else 0.8
    if rate < thr:
        frac = 0.20
    elif rate <= 0.95:
        frac = 0.10
    else:
        frac = 0.0

    gaps = (
        db.query(GapPool)
        .filter(GapPool.status == "free", GapPool.reason == "phase2_trigger")
        .order_by(GapPool.id.asc())
        .all()
    )
    if not gaps:
        return 0
    n_reserve = int(len(gaps) * frac)
    for g in gaps[:n_reserve]:
        g.status = "reserved"
    return n_reserve


def suggest_degrade_external(es: EventSetting, total_posters: int) -> bool:
    """True if even at max_load external cannot cover all external slot needs."""
    ce = es.confirmed_external or 0
    te = es.target_external_per_poster or 5
    mx = es.max_load_external or 0
    if ce <= 0 or mx <= 0:
        return False
    return ce * mx < total_posters * te


def try_assign_one_gap_after_submit(db: Session, user: User, es: EventSetting) -> int | None:
    """Phase2+: give submitting judge one gap task if under load cap. Returns new poster_id or None.

    Late judges (checked in after Phase2) are capped at initial_tasks to match their available
    time. Regular judges are capped at max_load.
    """
    if es.phase2_triggered_at is None or user.judge_type is None:
        return None
    jt = user.judge_type.value if hasattr(user.judge_type, "value") else str(user.judge_type)
    phase2_at = es.phase2_triggered_at
    is_late = user.checkin_at is not None and user.checkin_at > phase2_at
    if is_late:
        cap = (es.initial_tasks_external if jt == "external" else es.initial_tasks_student) or 1
    else:
        cap = _max_load_for_judge(es, jt)
    if _assigned_count(db, user.id) >= cap:
        return None

    gaps = db.query(GapPool).filter(GapPool.slot_type == jt).all()
    if is_late:
        gaps = sorted(gaps, key=lambda g: (0 if g.status == "reserved" else 1, g.id))
    else:
        gaps = sorted(gaps, key=lambda g: g.id)

    for gap in gaps:
        if gap.status == "reserved" and not is_late:
            continue
        poster = db.query(Poster).filter(Poster.id == gap.poster_id).first()
        if not poster:
            db.delete(gap)
            continue
        if count_assigned_for_slot(db, gap.poster_id, jt) >= poster_slot_cap(poster, jt):
            db.delete(gap)
            continue
        dup = (
            db.query(Assignment)
            .filter(Assignment.poster_id == gap.poster_id, Assignment.judge_id == user.id)
            .first()
        )
        if dup:
            continue
        pid = gap.poster_id
        db.add(
            Assignment(
                poster_id=pid,
                judge_id=user.id,
                slot_type=jt,
                assignment_type="auto",
                is_confirmed=False,
            )
        )
        db.delete(gap)
        db.flush()
        return pid
    return None


def try_assign_gap_for_late_checkin(db: Session, user: User, es: EventSetting) -> int:
    """After Phase2, assign up to initial_tasks gap(s) to a newly checked-in judge. Returns count."""
    if es.phase2_triggered_at is None or user.judge_type is None:
        return 0
    if user.checkin_at is None or user.checkin_at <= es.phase2_triggered_at:
        return 0
    assigned = 0
    while try_assign_one_gap_after_submit(db, user, es) is not None:
        assigned += 1
    return assigned


def release_judge_assignments_to_gap_pool(db: Session, judge: User) -> tuple[int, int]:
    """Mark judge left: remove unsubmitted assignments and add gap rows. Returns (gaps_added, removed).

    Uses row locks so concurrent ``leave`` for the same judge cannot double-insert gap_pool rows.
    Second call after a successful leave is a no-op (already ``left``, no assignments).
    """
    j = (
        db.query(User)
        .filter(User.id == judge.id, User.role == UserRole.JUDGE)
        .with_for_update()
        .first()
    )
    if not j:
        return 0, 0
    if j.judge_presence_status == "left":
        return 0, 0

    assignments = (
        db.query(Assignment)
        .filter(Assignment.judge_id == j.id)
        .order_by(Assignment.id.asc())
        .with_for_update()
        .all()
    )
    gaps_added = 0
    removed = 0
    for a in assignments:
        ev = (
            db.query(Evaluation)
            .filter(Evaluation.poster_id == a.poster_id, Evaluation.judge_id == j.id)
            .first()
        )
        if ev is not None and ev.first_submitted_at is not None:
            continue
        st = a.slot_type
        db.add(
            GapPool(
                poster_id=a.poster_id,
                slot_type=st,
                status="free",
                reason="judge_left",
            )
        )
        gaps_added += 1
        db.delete(a)
        removed += 1
    j.judge_presence_status = "left"
    db.flush()
    return gaps_added, removed
