"""Add anonymous sessions and enforce owner-scoped profile/document data.

Revision ID: 0002_anonymous_session
Revises: 0001_initial_schema
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_anonymous_session"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _create_legacy_user(connection) -> int:
    users = sa.table(
        "users",
        sa.column("id", sa.Integer()),
        sa.column("is_legacy", sa.Boolean()),
        sa.column("created_at", sa.DateTime(timezone=True)),
    )
    return connection.execute(
        sa.insert(users).values(is_legacy=True).returning(users.c.id)
    ).scalar_one()


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("is_legacy", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        "anonymous_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("token_hash", name="uq_anonymous_sessions_token_hash"),
    )
    op.create_index("ix_anonymous_sessions_user_id", "anonymous_sessions", ["user_id"])
    op.create_index("ix_anonymous_sessions_expires_at", "anonymous_sessions", ["expires_at"])

    op.add_column("profiles", sa.Column("user_id", sa.Integer(), nullable=True))
    op.add_column("documents", sa.Column("user_id", sa.Integer(), nullable=True))

    connection = op.get_bind()
    profile_owners: dict[int, int] = {}
    for profile_id, user_id in connection.execute(
        sa.text("SELECT id, user_id FROM profiles ORDER BY id")
    ):
        if user_id is None:
            user_id = _create_legacy_user(connection)
            connection.execute(
                sa.text("UPDATE profiles SET user_id = :user_id WHERE id = :profile_id"),
                {"user_id": user_id, "profile_id": profile_id},
            )
        profile_owners[profile_id] = user_id

    orphan_owner: int | None = None
    for document_id, profile_id, required, user_id in connection.execute(
        sa.text("SELECT id, profile_id, required, user_id FROM documents ORDER BY id")
    ):
        if profile_id is not None and profile_id in profile_owners:
            owner_id = profile_owners[profile_id]
        elif not required:
            if orphan_owner is None:
                orphan_owner = _create_legacy_user(connection)
            owner_id = orphan_owner
        else:
            continue

        if user_id != owner_id:
            connection.execute(
                sa.text("UPDATE documents SET user_id = :user_id WHERE id = :document_id"),
                {"user_id": owner_id, "document_id": document_id},
            )

    with op.batch_alter_table("profiles") as batch_op:
        batch_op.alter_column("user_id", existing_type=sa.Integer(), nullable=False)
        batch_op.alter_column("name", existing_type=sa.String(), nullable=True)
        batch_op.alter_column("age", existing_type=sa.Integer(), nullable=True)
        batch_op.alter_column("state", existing_type=sa.String(), nullable=True)
        batch_op.alter_column("education", existing_type=sa.String(), nullable=True)
        batch_op.alter_column("course", existing_type=sa.String(), nullable=True)
        batch_op.alter_column("annual_income", existing_type=sa.Float(), nullable=True)
        batch_op.alter_column(
            "student_status",
            existing_type=sa.Boolean(),
            nullable=True,
            server_default=None,
        )
        batch_op.alter_column("category", existing_type=sa.String(), nullable=True)
        batch_op.create_foreign_key(
            "fk_profiles_user_id_users",
            "users",
            ["user_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_unique_constraint("uq_profiles_user_id", ["user_id"])
        batch_op.create_unique_constraint("uq_profiles_id_user_id", ["id", "user_id"])

    with op.batch_alter_table("documents") as batch_op:
        batch_op.create_foreign_key(
            "fk_documents_user_id_users",
            "users",
            ["user_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch_op.create_foreign_key(
            "fk_documents_profile_owner",
            "profiles",
            ["profile_id", "user_id"],
            ["id", "user_id"],
            ondelete="CASCADE",
        )
        batch_op.create_check_constraint(
            "ck_documents_owner_required",
            "required OR user_id IS NOT NULL",
        )

    op.create_index("ix_profiles_user_id", "profiles", ["user_id"])
    op.create_index("ix_documents_user_id", "documents", ["user_id"])


def downgrade() -> None:
    raise RuntimeError(
        "This ownership migration is intentionally irreversible. Restore a database backup to downgrade."
    )
