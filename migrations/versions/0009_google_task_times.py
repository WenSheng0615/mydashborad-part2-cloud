"""Store Google task clock times per FocusFlow account."""
from alembic import op
import sqlalchemy as sa

revision = "0009_google_task_times"
down_revision = "0008_calendar_labels"
branch_labels = depends_on = None


def upgrade():
    op.create_table("google_task_times",
        sa.Column("user_email", sa.String(), primary_key=True),
        sa.Column("list_id", sa.String(), primary_key=True),
        sa.Column("task_id", sa.String(), primary_key=True),
        sa.Column("due_time", sa.String(5), nullable=False))


def downgrade():
    if op.get_bind().execute(sa.text("SELECT count(*) FROM google_task_times")).scalar():
        raise RuntimeError("Back up task times before downgrading")
    op.drop_table("google_task_times")
