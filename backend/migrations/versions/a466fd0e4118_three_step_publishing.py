"""three_step_publishing

Revision ID: a466fd0e4118
Revises: 453511513d7d
Create Date: 2026-11-28 00:10:34.089122
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'a466fd0e4118'
down_revision: Union[str, None] = '453511513d7d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('news_scripts', sa.Column('full_article', sa.Text(), nullable=False, server_default=''))
    op.add_column('news_scripts', sa.Column('broadcast_graphics_text', sa.JSON(), nullable=False, server_default='[]'))
    with op.batch_alter_table('news_stories') as batch_op:
        batch_op.add_column(sa.Column('published_by_id', sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column('published_at', sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index('ix_news_stories_published_by_id', ['published_by_id'], unique=False)
        batch_op.create_foreign_key('fk_news_stories_published_by_id', 'users', ['published_by_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    with op.batch_alter_table('news_stories') as batch_op:
        batch_op.drop_constraint('fk_news_stories_published_by_id', type_='foreignkey')
        batch_op.drop_index('ix_news_stories_published_by_id')
        batch_op.drop_column('published_at')
        batch_op.drop_column('published_by_id')
    op.drop_column('news_scripts', 'broadcast_graphics_text')
    op.drop_column('news_scripts', 'full_article')
