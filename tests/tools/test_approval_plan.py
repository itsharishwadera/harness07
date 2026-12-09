"""Session Plan mode (``tools.approval_plan``): while on, dispatch runs only the read-only tools and refuses
everything else with a tool error; the flag round-trips through the session row, moves with a continuation
and is cleared with the session."""

import json

import pytest

from model_tools import handle_function_call
from persistence.conversation.sessions import session_plan_mode_enabled
from persistence_assembly import open_persistence, profile_scope
from tests.fixtures.storage_read import session_row
from tests.fixtures.storage_seed import seed_session
from tools import approval
from tools.approval_context import reset_current_session_key, set_current_session_key
from tools.approval_plan import (
    READ_ONLY_TOOLS,
    is_session_plan_enabled,
    restore_session_plan,
    toggle_session_plan,
)
from tools.approval_yolo import transfer_session_yolo, with_session_yolo


@pytest.fixture(autouse=True)
def _clean():
    yield
    for key in ("p1", "p2"):
        approval.clear_session(key)


@pytest.fixture
def db(tmp_path):
    database = open_persistence(profile_scope(home=tmp_path))
    yield database
    database.close()


def _dispatch(name, args):
    token = set_current_session_key("p1")
    try:
        return json.loads(handle_function_call(name, args))
    finally:
        reset_current_session_key(token)


def test_plan_mode_refuses_writing_tools_and_lets_reads_through(tmp_path):
    target = tmp_path / "plan.txt"
    toggle_session_plan("p1", True)

    refused = _dispatch("write_file", {"path": str(target), "content": "x"})
    assert "Plan mode is on" in json.dumps(refused) and not target.exists()
    assert "Plan mode is on" in json.dumps(_dispatch("terminal", {"command": "echo hi"}))
    assert "Plan mode is on" in json.dumps(_dispatch("some_mcp_server_tool", {}))  # unknown tools fail closed

    target.write_text("hello", encoding="utf-8")
    assert "Plan mode is on" not in json.dumps(_dispatch("read_file", {"path": str(target)}))
    assert {"read_file", "search_files", "web_search"} <= READ_ONLY_TOOLS

    toggle_session_plan("p1", False)  # the user approves the plan: writes run again
    after = tmp_path / "after.txt"
    _dispatch("write_file", {"path": str(after), "content": "done"})
    assert after.read_text(encoding="utf-8") == "done"


def test_plan_mode_round_trips_through_the_row_and_moves_with_the_conversation(db):
    assert toggle_session_plan("p1", True, persist=lambda on: db.sessions.set_plan_mode("p1", on)) is True
    seed_session(db, "p1", "tui", model_config=with_session_yolo({}, "p1"))
    assert session_plan_mode_enabled(session_row(db, "p1")["model_config"])

    approval.clear_session("p1")  # the session ends (or a new process starts): the live flag is gone
    assert not is_session_plan_enabled("p1")
    restore_session_plan("p1", session_plan_mode_enabled(session_row(db, "p1")["model_config"]))
    assert is_session_plan_enabled("p1")

    transfer_session_yolo("p1", "p2")  # compression or /branch continues under a new id
    assert is_session_plan_enabled("p2") and not is_session_plan_enabled("p1")
