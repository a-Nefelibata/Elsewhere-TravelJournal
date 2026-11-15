"""Persist the last save time of a ranking; backfill old records from creation."""
from alembic import op
import sqlalchemy as sa

revision = '0007'
down_revision = '0006'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('rankings', sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True))
    op.execute('UPDATE rankings SET updated_at = created_at')
    op.alter_column('rankings', 'updated_at', nullable=False, server_default=sa.func.now())


def downgrade():
    op.drop_column('rankings', 'updated_at')
