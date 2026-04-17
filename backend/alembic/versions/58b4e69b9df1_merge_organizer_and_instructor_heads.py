"""merge_organizer_and_instructor_heads

Revision ID: 58b4e69b9df1
Revises: add_organizer_users, add_poster_instructor
Create Date: 2026-04-17 14:18:46.817541

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '58b4e69b9df1'
down_revision = ('add_organizer_users', 'add_poster_instructor')
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass

