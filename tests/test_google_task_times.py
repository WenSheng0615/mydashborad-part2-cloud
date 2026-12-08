from unittest.mock import MagicMock

import database
from routers import tasks


def test_task_time_shared_between_sessions_and_private_to_owner(alice, monkeypatch):
    service = MagicMock()
    service.tasklists().list().execute.return_value = {"items": [{"id": "list"}]}
    api = service.tasks()
    api.insert().execute.return_value = {"id": "task"}
    api.list().execute.return_value = {"items": [
        {"id": "task", "title": "test", "status": "needsAction", "due": "2026-12-08T00:00:00Z"}]}
    monkeypatch.setattr(tasks, "_tasks_service", lambda request: (service, None))
    fields = dict(content="test", due_date="2026-12-08", due_time="14:37", list_id="list")
    assert alice.post("/api/tasks/add", data=fields).status_code == 200
    assert api.insert.call_args.kwargs["body"] == {"title":"test","due":"2026-12-08T00:00:00Z"}

    def saved():
        return alice.get("/api/tasks/").json()["todo"][0]["due_time"]

    for sid, email, expected in [
        ("second", "alice@example.test", "14:37"), ("other", "bob@example.test", "")]:
        database.save_session(sid, "{}", email, 3600)
        alice.cookies.set("session_id", sid)
        assert saved() == expected
    alice.cookies.set("session_id", "second")
    fields.update(task_id="task", stage="todo", due_time="00:00")
    assert alice.post("/api/tasks/update", data=fields).status_code == 200
    assert saved() == "00:00"
    fields["due_time"] = "25:67"
    assert alice.post("/api/tasks/update", data=fields).status_code == 422
    assert saved() == "00:00"
    fields["due_time"] = ""
    api.patch().execute.side_effect = RuntimeError("offline")
    assert alice.post("/api/tasks/update", data=fields).status_code == 500
    assert saved() == "00:00"
    api.patch().execute.side_effect = None
    assert alice.post("/api/tasks/update", data=fields).status_code == 200
    assert saved() == ""
    fields["due_time"] = "23:59"
    assert alice.post("/api/tasks/update", data=fields).status_code == 200
    assert alice.post("/api/tasks/delete", data=fields).status_code == 200
    assert saved() == ""
