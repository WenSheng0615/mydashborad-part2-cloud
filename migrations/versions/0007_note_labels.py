"""Account-owned labels shared by notes."""
from alembic import op
import sqlalchemy as sa

revision = "0007_note_labels"
down_revision = "0006_account_connections"
branch_labels = depends_on = None


def upgrade():
    op.create_table("note_labels",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_email", sa.String(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("hex_color", sa.String(7), nullable=False))
    op.create_index("ix_note_labels_user_email", "note_labels", ["user_email"])
    op.execute("ALTER TABLE notes ADD COLUMN label_id VARCHAR REFERENCES note_labels(id)")


def downgrade():
    if op.get_bind().execute(sa.text("SELECT count(*) FROM note_labels")).scalar():
        raise RuntimeError("Restore a backup to preserve existing note labels")
    op.drop_column("notes", "label_id")
    op.drop_table("note_labels")
