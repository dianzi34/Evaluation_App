"""Shared utility: compute the display label for a judge (used by monitor + leaderboard)."""
from __future__ import annotations

import re

from app.models.user import User

_BACKUP_MIN = 101


def _email_lower(email: str | None) -> str:
    return (email or "").strip().lower()


def _is_local_seed_judge(email: str | None) -> bool:
    e = _email_lower(email)
    return e.endswith("@showcase.local") or e.endswith("@livesim.local")


def judge_display_id(j: User) -> str:
    """UI label: Gmail ``J-N``; local seed ``J-PN`` / ``J-PBN``; others ``J-{id}``."""
    em = _email_lower(j.email)
    if em.endswith("@gmail.com"):
        m = re.search(r"(?:external|student)?[jJ]udge(\d+)@", em)
        if m:
            return f"J-{int(m.group(1))}"
        if j.account_number is not None and j.account_number < _BACKUP_MIN:
            return f"J-{j.account_number}"
        return f"J-{j.id}"
    if _is_local_seed_judge(em):
        an = j.account_number
        if an is not None and an >= _BACKUP_MIN:
            return f"J-PB{an - 100}"
        if an is not None:
            return f"J-P{an}"
        m = re.search(r"(?:judge|external[jJ]udge|student[jJ]udge|livesim_\w+_[rb]_)(\d+)@", em)
        if m:
            return f"J-P{int(m.group(1))}"
        return f"J-{j.id}"
    an = j.account_number
    if an is not None:
        return f"J-B{an - 100}" if an >= _BACKUP_MIN else f"J-{an}"
    return f"J-{j.id}"
