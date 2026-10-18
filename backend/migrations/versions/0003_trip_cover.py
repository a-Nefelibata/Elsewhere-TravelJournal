"""Optional uploaded cover for each trip; existing trips remain without a cover.

Revision ID: 0003
Revises: 0002
"""
from alembic import op
import sqlalchemy as sa

revision = '0003'
down_revision = '0002'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('trips', sa.Column('cover_media_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_trips_cover_media_id_media', 'trips', 'media', ['cover_media_id'], ['id'], ondelete='SET NULL')


def downgrade():
    op.drop_constraint('fk_trips_cover_media_id_media', 'trips', type_='foreignkey')
    op.drop_column('trips', 'cover_media_id')
