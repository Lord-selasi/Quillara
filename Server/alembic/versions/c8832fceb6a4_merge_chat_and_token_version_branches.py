"""merge_chat_and_token_version_branches

Revision ID: c8832fceb6a4
Revises: c7d3e8f2a1b4, f1a2b3c4d5e6
Create Date: 2026-05-20 11:47:56.999474

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c8832fceb6a4'
down_revision: Union[str, None] = ('c7d3e8f2a1b4', 'f1a2b3c4d5e6')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
