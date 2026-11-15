"""Rankings retain only their non-null last update timestamp."""
from alembic import op
import sqlalchemy as sa

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade():
    op.drop_column('rankings', 'created_at')


def downgrade():
    # Original creation times were intentionally removed; use the retained timestamp.
    op.add_column('rankings', sa.Column('created_at', sa.DateTime(timezone=True), nullable=True))
    op.execute('UPDATE rankings SET created_at = updated_at')
    op.alter_column('rankings', 'created_at', nullable=False, server_default=sa.func.now())
