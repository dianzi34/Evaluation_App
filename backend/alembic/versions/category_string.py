"""change posters.category from enum to varchar."""

from alembic import op
import sqlalchemy as sa

revision = "category_string"
down_revision = "add_bpc_evaluations"
depends_on = None


def upgrade() -> None:
    # Cast the existing enum column to text, then rename the type
    op.execute(
        "ALTER TABLE posters ALTER COLUMN category TYPE VARCHAR USING category::text"
    )
    # Drop the now-unused PostgreSQL enum type (may not exist in all envs; ignore if absent)
    op.execute("DROP TYPE IF EXISTS postercategory")


def downgrade() -> None:
    # Recreate the enum type and cast back (best-effort; rows with non-enum values will error)
    op.execute(
        """
        DO $$ BEGIN
            CREATE TYPE postercategory AS ENUM (
                'AI', 'Web Development', 'Mobile App', 'Data Science',
                'Cybersecurity', 'Game Development', 'UX/UI Design',
                'Research/Capstone', 'Other'
            );
        EXCEPTION WHEN duplicate_object THEN NULL;
        END $$
        """
    )
    op.execute(
        "ALTER TABLE posters ALTER COLUMN category TYPE postercategory USING category::postercategory"
    )
