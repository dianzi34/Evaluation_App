"""Parse pool judge account sequence from email (externalJudge01@..., studentJudge01@...)."""

import re


def parse_pool_account_number(email: str | None) -> int | None:
    if not email:
        return None
    m = re.search(r"external[jJ]udge(\d+)", email)
    if m:
        return int(m.group(1))
    m = re.search(r"student[jJ]udge(\d+)", email)
    if m:
        return int(m.group(1))
    return None
