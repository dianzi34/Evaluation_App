#!/usr/bin/env python3
"""
Remove local seed data (LiveSim + @showcase.local judges + any non-core posters).

Keeps:
  - Organizer + all judges with @gmail.com
  - Exactly the six MVP posters from create_test_data (by title match)

Then resets assignments (and related rows) on those six posters and recreates the default
assignment grid from create_test_data.create_assignments.

Usage (from repo):
  cd backend && python scripts/clear_local_seed_keep_gmail_core.py

Requires DATABASE_URL. Intended for dev DB only.
"""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

from sqlalchemy import func, or_

_BACKEND_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_BACKEND_ROOT))

from app.core.database import SessionLocal  # noqa: E402
from app.models.assignment import Assignment, AssignmentHistory  # noqa: E402
from app.models.evaluation import Evaluation  # noqa: E402
from app.models.gap_pool import GapPool  # noqa: E402
from app.models.in_app_message import InAppMessage, MessageReceipt  # noqa: E402
from app.models.poster import Poster  # noqa: E402
from app.models.poster_score import PosterScore  # noqa: E402
from app.models.user import User, UserRole  # noqa: E402


# Titles from create_test_data.create_posters (exact match)
CANONICAL_POSTER_TITLES = frozenset(
    {
        "AI-Powered Healthcare Assistant",
        "Sustainable Energy Management System",
        "Mobile Learning Platform",
        "Cybersecurity Threat Detection",
        "Interactive Game Design",
        "E-commerce Web Application",
    }
)


def _load_create_test_data():
    path = Path(__file__).resolve().parent / "create_test_data.py"
    spec = importlib.util.spec_from_file_location("create_test_data", path)
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    return mod


def _load_seed_live_scale_demo():
    path = Path(__file__).resolve().parent / "organizer_live_progress_demo" / "seed_live_scale_demo.py"
    spec = importlib.util.spec_from_file_location("seed_live_scale_demo", path)
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(mod)
    return mod


def cascade_remove_posters_and_judges(db, poster_ids: list[int], judge_ids: list[int]) -> None:
    """Same FK-safe order as seed_live_scale_demo.reset_livesim (subset delete)."""
    if not poster_ids and not judge_ids:
        return

    a_conds = []
    if poster_ids:
        a_conds.append(Assignment.poster_id.in_(poster_ids))
    if judge_ids:
        a_conds.append(Assignment.judge_id.in_(judge_ids))
    assignment_ids = [r[0] for r in db.query(Assignment.id).filter(or_(*a_conds)).all()]

    if assignment_ids:
        db.query(AssignmentHistory).filter(AssignmentHistory.assignment_id.in_(assignment_ids)).delete(
            synchronize_session=False
        )

    h_conds = []
    if poster_ids:
        h_conds.append(AssignmentHistory.poster_id.in_(poster_ids))
    if judge_ids:
        h_conds.append(AssignmentHistory.judge_id.in_(judge_ids))
        h_conds.append(AssignmentHistory.changed_by.in_(judge_ids))
    if h_conds:
        db.query(AssignmentHistory).filter(or_(*h_conds)).delete(synchronize_session=False)

    e_conds = []
    if poster_ids:
        e_conds.append(Evaluation.poster_id.in_(poster_ids))
    if judge_ids:
        e_conds.append(Evaluation.judge_id.in_(judge_ids))
    if e_conds:
        db.query(Evaluation).filter(or_(*e_conds)).delete(synchronize_session=False)

    db.query(Assignment).filter(or_(*a_conds)).delete(synchronize_session=False)

    if poster_ids:
        db.query(GapPool).filter(GapPool.poster_id.in_(poster_ids)).delete(synchronize_session=False)
        db.query(PosterScore).filter(PosterScore.poster_id.in_(poster_ids)).delete(synchronize_session=False)

    if judge_ids:
        db.query(MessageReceipt).filter(MessageReceipt.user_id.in_(judge_ids)).delete(synchronize_session=False)
        db.query(InAppMessage).filter(InAppMessage.created_by.in_(judge_ids)).update(
            {InAppMessage.created_by: None},
            synchronize_session=False,
        )

    if judge_ids:
        db.query(User).filter(User.id.in_(judge_ids)).delete(synchronize_session=False)
    if poster_ids:
        db.query(Poster).filter(Poster.id.in_(poster_ids)).delete(synchronize_session=False)


def reset_core_poster_workload(db, canonical_ids: list[int]) -> None:
    """Clear assignments / evals / scores / gaps / history tied only to the six core posters."""
    if not canonical_ids:
        return
    pset = canonical_ids
    assignment_ids = [r[0] for r in db.query(Assignment.id).filter(Assignment.poster_id.in_(pset)).all()]
    if assignment_ids:
        db.query(AssignmentHistory).filter(AssignmentHistory.assignment_id.in_(assignment_ids)).delete(
            synchronize_session=False
        )
    db.query(AssignmentHistory).filter(AssignmentHistory.poster_id.in_(pset)).delete(synchronize_session=False)
    db.query(Evaluation).filter(Evaluation.poster_id.in_(pset)).delete(synchronize_session=False)
    db.query(Assignment).filter(Assignment.poster_id.in_(pset)).delete(synchronize_session=False)
    db.query(GapPool).filter(GapPool.poster_id.in_(pset)).delete(synchronize_session=False)
    db.query(PosterScore).filter(PosterScore.poster_id.in_(pset)).delete(synchronize_session=False)


def main() -> None:
    db = SessionLocal()
    ctd = _load_create_test_data()
    ls = _load_seed_live_scale_demo()
    try:
        print("Step 1: reset LiveSim (posters + @livesim.local judges + dependents)…")
        pp, pu = ls.reset_livesim(db)
        db.commit()
        print(f"  removed posters={pp}, users={pu}")

        print("Step 2: remove @showcase.local judges and any non-canonical posters…")
        judge_ids = [
            r[0]
            for r in db.query(User.id).filter(User.email.like("%@showcase.local")).all()
        ]
        poster_ids = [
            r[0]
            for r in db.query(Poster.id).filter(~Poster.title.in_(list(CANONICAL_POSTER_TITLES))).all()
        ]
        cascade_remove_posters_and_judges(db, poster_ids, judge_ids)
        db.commit()
        print(f"  removed extra posters={len(poster_ids)}, showcase judges={len(judge_ids)}")

        ls.sync_posters_id_sequence(db)
        db.commit()

        posters = (
            db.query(Poster)
            .filter(Poster.title.in_(list(CANONICAL_POSTER_TITLES)))
            .order_by(Poster.id.asc())
            .all()
        )
        if len(posters) != 6:
            print(
                f"⚠️  Expected 6 canonical posters, found {len(posters)}. "
                "Skipping assignment recreate — restore from backup or run create_test_data."
            )
            return

        judges = (
            db.query(User)
            .filter(User.role == UserRole.JUDGE, func.lower(User.email).like("%@gmail.com"))
            .all()
        )
        if len(judges) < 8:
            print(f"⚠️  Expected 8 Gmail judges, found {len(judges)}. Still recreating assignments for those present.")

        print("Step 3: reset workload on 6 core posters + recreate default assignments…")
        reset_core_poster_workload(db, [p.id for p in posters])
        db.commit()

        n = ctd.create_assignments(db, judges, posters)
        db.commit()
        print(f"  create_assignments → {n} rows")

        print("Done. Kept Gmail judges + 6 MVP posters; local seed removed.")
    except Exception as e:
        db.rollback()
        print(f"Error: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
