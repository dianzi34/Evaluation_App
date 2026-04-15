"""Parse pool judge account sequence from email (judge01@..., externalJudge01@...)."""

import re


def parse_pool_account_number(email: str | None) -> int | None:
    if not email:
        return None
    # New format: judge01@showcase.local
    m = re.search(r"(?<![a-zA-Z])judge(\d+)@", email, re.IGNORECASE)
    if m:
        return int(m.group(1))
    # Legacy formats
    m = re.search(r"external[jJ]udge(\d+)", email)
    if m:
        return int(m.group(1))
    m = re.search(r"student[jJ]udge(\d+)", email)
    if m:
        return int(m.group(1))
    return None
