"""Add users.account_number for pool order (PRD round-robin grouping)

Revision ID: g7h8i9j0k1l2
Revises: f1a2b3c4d5e6
"""

import re

import sqlalchemy as sa
from alembic import op
from sqlalchemy import text

revision = "g7h8i9j0k1l2"
down_revision = "f1a2b3c4d5e6"
branch_labels = None
depends_on = None


def _parse_account_number(email: str | None) -> int | None:
    if not email:
        return None
    m = re.search(r"external[jJ]udge(\d+)", email)
    if m:
        return int(m.group(1))
    m = re.search(r"student[jJ]udge(\d+)", email)
    if m:
        return int(m.group(1))
    return None


def upgrade() -> None:
    op.add_column("users", sa.Column("account_number", sa.Integer(), nullable=True))
    op.create_index("ix_users_account_number", "users", ["account_number"], unique=False)

    conn = op.get_bind()
    rows = conn.execute(text("SELECT id, email FROM users")).fetchall()
    for row in rows:
        uid, email = row[0], row[1]
        n = _parse_account_number(email)
        if n is not None:
            conn.execute(
                text("UPDATE users SET account_number = :n WHERE id = :id"),
                {"n": n, "id": uid},
            )


def downgrade() -> None:
    op.drop_index("ix_users_account_number", table_name="users")
    op.drop_column("users", "account_number")
