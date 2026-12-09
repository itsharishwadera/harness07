"""After a completed turn the gateway sends ``session.suggestion``, worked out as the session's own
profile: its config decides whether the call happens, and the call runs under its home."""

import json
import threading
from types import SimpleNamespace

import pytest

import agent.next_message_suggestion as nms
from hermes_constants import get_hermes_home


@pytest.fixture
def profile_b(tmp_path, monkeypatch):
    launch = tmp_path / ".hermes"
    b = launch / "profiles" / "b"
    b.mkdir(parents=True)
    monkeypatch.setenv("HERMES_HOME", str(launch))
    return b


def _start(monkeypatch, session: dict):
    from tui_gateway import server
    events, done = [], threading.Event()

    def emit(event, sid, payload=None):
        events.append((event, sid, payload))
        done.set()

    monkeypatch.setattr(server, "_emit", emit)
    agent = SimpleNamespace(model="main-model", provider="anthropic", base_url="", api_key="k", api_mode="",
                            session_id="s1")
    server._start_next_message_suggestion("ui-1", session, SimpleNamespace(agent=agent), "fix it", "Fixed. Run tests?")
    return events, done


def test_the_suggestion_is_sent_as_the_sessions_profile(profile_b, monkeypatch):
    seen = {}

    def fake_call_llm(**kwargs):
        seen["home"] = get_hermes_home()
        seen["runtime"] = kwargs["main_runtime"]
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(
            content=json.dumps({"suggestion": "Run the tests"})))])

    monkeypatch.setattr(nms, "call_llm", fake_call_llm)
    events, done = _start(monkeypatch, {"profile_home": str(profile_b)})

    assert done.wait(10)
    assert events == [("session.suggestion", "ui-1", {"text": "Run the tests"})]
    assert seen["home"] == profile_b
    assert seen["runtime"]["provider"] == "anthropic"


def test_the_profiles_config_can_turn_it_off(profile_b, monkeypatch):
    (profile_b / "config.yaml").write_text(
        "auxiliary:\n  next_message_suggestion:\n    enabled: false\n", encoding="utf-8")
    called = threading.Event()
    monkeypatch.setattr(nms, "call_llm", lambda **_kwargs: called.set())

    events, _done = _start(monkeypatch, {"profile_home": str(profile_b)})

    assert not called.wait(0.5)
    assert events == []
