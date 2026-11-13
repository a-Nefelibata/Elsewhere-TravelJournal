"""Normalize Taiwan cities under China while preserving city references.

Revision ID: 0005
Revises: 0004
"""
from alembic import op
import sqlalchemy as sa

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade():
    # A fresh database has no catalogue yet. Create CN only when needed.
    op.execute(sa.text("""
        INSERT INTO countries (code, name, continent)
        SELECT 'CN', 'China', 'AS' WHERE EXISTS (SELECT 1 FROM countries WHERE code = 'TW')
        ON CONFLICT (code) DO NOTHING
    """))
    op.execute(sa.text("UPDATE cities SET country_code = 'CN', region = '台湾' WHERE country_code = 'TW'"))
    op.execute(sa.text("DELETE FROM countries WHERE code = 'TW'"))


def downgrade():
    # Data normalization is retained on schema rollback. Original regions and
    # country provenance cannot be reconstructed without a pre-migration backup.
    pass
