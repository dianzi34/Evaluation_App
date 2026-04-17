"""add instructor column to posters table."""

from alembic import op
import sqlalchemy as sa

revision = "add_poster_instructor"
down_revision = "category_string"
depends_on = None


def upgrade() -> None:
    op.add_column("posters", sa.Column("instructor", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("posters", "instructor")
