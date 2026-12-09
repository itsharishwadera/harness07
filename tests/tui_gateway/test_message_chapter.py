"""``message.chapter`` pins a reply as a chapter of the transcript (Claude Code's "Pin as chapter").

The pin is display metadata on the stored row, like a reaction: a resume hands it back to the client,
and the conversation the model replays never changes (prompt caching, root AGENTS.md).
"""

from persistence.conversation.messages import ConversationRequest
from persistence_assembly import open_persistence, profile_scope
from tests.fixtures.storage_read import conversation
from tests.fixtures.storage_seed import seed_messages
from tui_gateway import server


def _desktop_session(monkeypatch, db):
    monkeypatch.setattr(server, "_get_db", lambda: db)
    monkeypatch.setattr(server, "_schedule_agent_build", lambda _sid: None)
    monkeypatch.setattr(server, "_schedule_session_cap_enforcement", lambda: None)
    monkeypatch.setattr(server, "_register_session_cwd", lambda _session: None)
    resp = server.handle_request(
        {"id": "c", "method": "session.create", "params": {"cols": 96, "source": "desktop"}})
    assert "result" in resp, resp
    sid, key = resp["result"]["session_id"], resp["result"]["stored_session_id"]
    assert server._ensure_session_db_row(server._sessions[sid]) is not False
    return sid, key


def _wire(db, key):
    """The replay as it goes to the model: ``build_api_messages`` drops ``display_metadata`` from every copy."""
    return [{k: v for k, v in m.items() if k != "display_metadata"} for m in conversation(db, key)]


def _chapter(sid, **params):
    return server.handle_request({"id": "p", "method": "message.chapter", "params": {"session_id": sid, **params}})


def test_pin_reaches_the_resume_and_unpin_clears_it_without_touching_the_replay(monkeypatch, tmp_path):
    db = open_persistence(profile_scope(home=tmp_path))
    sid, key = _desktop_session(monkeypatch, db)
    try:
        seed_messages(db, key, {"role": "user", "content": "set it up"}, {"role": "assistant", "content": "done"})
        wire_before = _wire(db, key)

        got = _chapter(sid, newest_role="assistant", title="  Getting\n set up ")
        assert got["result"]["chapter"] == "Getting set up", got
        row_id = got["result"]["row_id"]

        history = server.handle_request({"id": "h", "method": "session.history", "params": {"session_id": sid}})
        pinned = [m for m in history["result"]["messages"] if (m.get("display_metadata") or {}).get("chapter")]
        assert [(m["role"], m["display_metadata"]["chapter"]) for m in pinned] == [("assistant", "Getting set up")]
        # What the model is sent is exactly what it was: the pin lives beside the conversation, not in it.
        assert _wire(db, key) == wire_before

        assert _chapter(sid, row_id=row_id, title=None)["result"] == {"row_id": row_id, "chapter": None}
        rows = conversation(db, key, ConversationRequest(include_row_ids=True))
        assert not any("chapter" in (r.get("display_metadata") or {}) for r in rows)
    finally:
        server._sessions.pop(sid, None)
        db.close()


def test_blank_titles_and_foreign_rows_are_refused(monkeypatch, tmp_path):
    db = open_persistence(profile_scope(home=tmp_path))
    sid, key = _desktop_session(monkeypatch, db)
    try:
        seed_messages(db, key, {"role": "assistant", "content": "a reply"})
        assert _chapter(sid, newest_role="assistant", title="   ")["error"]["code"] == 4026
        assert _chapter(sid, row_id=999_999, title="Nope")["error"]["code"] == 4040
        assert _chapter(sid, title="No row named")["error"]["code"] == 4023
    finally:
        server._sessions.pop(sid, None)
        db.close()
