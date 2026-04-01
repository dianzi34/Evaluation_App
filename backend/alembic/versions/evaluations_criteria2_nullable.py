"""evaluations.criteria2 nullable: Discovery+Seeds posters do not score Execution (C2).

Research track still requires and stores C2. Column kept for one table for all tracks.
"""

from alembic import op
import sqlalchemy as sa

revision = "eval_c2_null"
down_revision = "m1n2o3p4q5r6"  # last known head - may need fix
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "evaluations",
        "criteria2",
        existing_type=sa.Integer(),
        nullable=True,
    )


def downgrade() -> None:
    op.execute(
        "UPDATE evaluations SET criteria2 = 3 WHERE criteria2 IS NULL"
    )
    op.alter_column(
        "evaluations",
        "criteria2",
        existing_type=sa.Integer(),
        nullable=False,
    )
