import database


def test_shared_note_labels(alice):
    path = "/api/notes/"
    label = alice.post(path+"labels", data={"name":"不緊急","hex_color":"#f3f3f3"}).json()
    assert label["hex_color"] == "#F3F3F3"
    for title in ["A","B"]:
        assert alice.post(path+"add", data={"title":title,"label_id":label["id"]}).status_code == 200
    update = {"name":"稍後處理","hex_color":"#00CCDD","label_id":label["id"]}
    assert alice.post(path+"labels", data=update).status_code == 200
    data = alice.get(path).json()
    assert [n["label_id"] for n in data["notes"]] == [label["id"]]*2
    assert data["labels"] == [{"id":label["id"], "name":"稍後處理", "hex_color":"#00CCDD"}]
    database.save_session("bob-session","{}","bob@example.test",3600)
    alice.cookies.set("session_id","bob-session")
    assert alice.get(path).json()["labels"] == []
    assert alice.post(path+"labels",data=update).status_code == 404
    assert alice.post(path+"add",data={"title":"C","label_id":label["id"]}).status_code == 404
