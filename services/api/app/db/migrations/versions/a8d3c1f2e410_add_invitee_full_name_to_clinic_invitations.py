"""add invitee full_name to clinic_invitations

Revision ID: a8d3c1f2e410
Revises: 209589749f60
Create Date: 2026-12-05 15:05:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a8d3c1f2e410"
down_revision: str | None = "209589749f60"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("clinic_invitations", sa.Column("full_name", sa.String(length=160), nullable=True))


def downgrade() -> None:
    op.drop_column("clinic_invitations", "full_name")
