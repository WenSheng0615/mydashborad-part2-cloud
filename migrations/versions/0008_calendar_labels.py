"""Personal calendar labels and event assignments."""
from alembic import op
import sqlalchemy as sa

revision = "0008_calendar_labels"
down_revision = "0007_note_labels"
branch_labels = depends_on = None


def upgrade():
    op.create_table("calendar_labels",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_email", sa.String(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("hex_color", sa.String(7), nullable=False))
    op.create_index("ix_calendar_labels_user_email", "calendar_labels", ["user_email"])
    op.create_table("event_labels",
        sa.Column("user_email", sa.String(), primary_key=True),
        sa.Column("event_key", sa.String(), primary_key=True),
        sa.Column("label_id", sa.String(), sa.ForeignKey("calendar_labels.id"), nullable=False))


def downgrade():
    if op.get_bind().execute(sa.text("SELECT count(*) FROM calendar_labels")).scalar():
        raise RuntimeError("Restore a backup to preserve calendar labels")
    op.drop_table("event_labels")
    op.drop_table("calendar_labels")
