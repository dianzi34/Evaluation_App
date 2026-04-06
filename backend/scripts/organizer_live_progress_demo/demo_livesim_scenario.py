#!/usr/bin/env python3
"""
After seed_live_scale_demo.py: simulate realistic arrival times and (optional) light workload.

Arrival model (who is "here"):
  - External regular: first N check in with staggered checkin_at in the past (--ext-arrived 22 of 30)
  - Student regular: first M check in (--stu-arrived 15 of 20)
  - Backup pools: first few of each type check in (--backup-arrived-each 4)
  Remaining judges stay not arrived (is_available_for_event=False, checkin_at=None).

Scoring / pace (monitor "Speed" + slow heuristic):
  - Slow flags use server time vs checkin_at and last submitted_at (see monitor.py).
  - Optional --seed-eval: add a few assignments + submitted evaluations so some rows show green segments
    and idle judges can become "slow" after thresholds if you wait in real time.

Usage (after seed + migrations):
  python scripts/organizer_live_progress_demo/demo_livesim_scenario.py
  python scripts/organizer_live_progress_demo/demo_livesim_scenario.py --ext-arrived 25 --stu-arrived 18 --seed-eval
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

_BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(_BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.models.assignment import Assignment  # noqa: E402
from app.models.evaluation import Evaluation  # noqa: E402
from app.models.poster import Poster  # noqa: E402
from app.models.user import User, UserRole  # noqa: E402

DOMAIN = "livesim.local"


def _sorted_livesim_judges(db, prefix: str) -> list[User]:
    q = (
        db.query(User)
        .filter(User.role == UserRole.JUDGE, User.email.like(f"{prefix}%@{DOMAIN}"))
        .order_by(User.email.asc())
        .all()
    )
    return q


def apply_arrivals(
    db,
    *,
    ext_arrived: int,
    stu_arrived: int,
    backup_each: int,
    spread_minutes: int,
) -> None:
    now = datetime.now(timezone.utc)
    ext = _sorted_livesim_judges(db, "livesim_ext_r_")
    stu = _sorted_livesim_judges(db, "livesim_stu_r_")
    ext_b = _sorted_livesim_judges(db, "livesim_ext_b_")
    stu_b = _sorted_livesim_judges(db, "livesim_stu_b_")

    def stagger(u: User, idx: int, total: int) -> None:
        if total <= 1:
            off = 0
        else:
            off = int(spread_minutes * idx / max(total - 1, 1))
        u.is_available_for_event = True
        u.checkin_at = now - timedelta(minutes=off)

    def clear(u: User) -> None:
        u.is_available_for_event = False
        u.checkin_at = None

    for i, u in enumerate(ext):
        if i < ext_arrived:
            stagger(u, i, ext_arrived)
        else:
            clear(u)
    for i, u in enumerate(stu):
        if i < stu_arrived:
            stagger(u, i, stu_arrived)
        else:
            clear(u)
    for i, u in enumerate(ext_b):
        if i < backup_each:
            stagger(u, i, backup_each)
        else:
            clear(u)
    for i, u in enumerate(stu_b):
        if i < backup_each:
            stagger(u, i, backup_each)
        else:
            clear(u)


def seed_light_evals(db) -> tuple[int, int]:
    """Pair first N checked-in ext judges with first N LiveSim posters: assignment + spaced submits."""
    posters = (
        db.query(Poster)
        .filter(Poster.title.like("LiveSim Poster %"))
        .order_by(Poster.id.asc())
        .limit(8)
        .all()
    )
    judges = (
        db.query(User)
        .filter(
            User.role == UserRole.JUDGE,
            User.email.like("livesim_ext_r_%@livesim.local"),
            User.is_available_for_event.is_(True),
        )
        .order_by(User.id.asc())
        .limit(8)
        .all()
    )
    if not posters or not judges:
        return 0, 0
    now = datetime.now(timezone.utc)
    a_created = 0
    e_created = 0
    n = min(5, len(posters), len(judges))
    for i in range(n):
        j, p = judges[i], posters[i]
        if not db.query(Assignment).filter(Assignment.poster_id == p.id, Assignment.judge_id == j.id).first():
            db.add(
                Assignment(
                    poster_id=p.id,
                    judge_id=j.id,
                    slot_type="external",
                    is_confirmed=True,
                    assignment_type="manual",
                )
            )
            a_created += 1
        if i < n - 1 and not db.query(Evaluation).filter(Evaluation.poster_id == p.id, Evaluation.judge_id == j.id).first():
            ts = now - timedelta(minutes=25 + i * 18)
            db.add(
                Evaluation(
                    poster_id=p.id,
                    judge_id=j.id,
                    criteria1=4,
                    criteria2=4,
                    criteria3=4,
                    submitted_at=ts,
                    first_submitted_at=ts,
                    last_submitted_at=ts,
                    submission_version=1,
                )
            )
            e_created += 1
    return a_created, e_created


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--ext-arrived", type=int, default=22, help="External regular judges checked in (max 30)")
    p.add_argument("--stu-arrived", type=int, default=15, help="Student regular checked in (max 20)")
    p.add_argument("--backup-arrived-each", type=int, default=4, help="Backup ext/stu checked in per side (max 10)")
    p.add_argument(
        "--spread-minutes",
        type=int,
        default=90,
        help="Oldest check-in is this many minutes before newest among those who arrived",
    )
    p.add_argument("--seed-eval", action="store_true", help="Create sample assignments + submissions")
    args = p.parse_args()

    db = SessionLocal()
    try:
        apply_arrivals(
            db,
            ext_arrived=min(30, max(0, args.ext_arrived)),
            stu_arrived=min(20, max(0, args.stu_arrived)),
            backup_each=min(10, max(0, args.backup_arrived_each)),
            spread_minutes=max(1, args.spread_minutes),
        )
        msg = (
            f"Arrivals: ext_r≤{args.ext_arrived}, stu_r≤{args.stu_arrived}, "
            f"backup≤{args.backup_arrived_each} each; spread≈{args.spread_minutes}m"
        )
        if args.seed_eval:
            ac, ec = seed_light_evals(db)
            msg += f" | seed-eval: +{ac} assignments, +{ec} evaluations"
        db.commit()
        print(msg)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
