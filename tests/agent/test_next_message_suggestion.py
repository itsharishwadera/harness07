"""The next-message suggestion: one side call that never touches the conversation, and only a usable
one-liner reaches the composer."""

import json
from types import SimpleNamespace

import agent.next_message_suggestion as nms


def _reply(content: str):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


def test_it_is_a_separate_thinking_off_call_that_sees_the_ask_and_the_end_of_the_reply(monkeypatch):
    seen = {}

    def fake_call_llm(**kwargs):
        seen.update(kwargs)
        return _reply(json.dumps({"suggestion": "Run the tests again"}))

    monkeypatch.setattr(nms, "call_llm", fake_call_llm)
    reply = "x" * 10_000 + "\nWant me to run the tests again?"

    assert nms.generate_suggestion("fix the flaky test", reply) == "Run the tests again"
    assert seen["task"] == "next_message_suggestion"
    assert seen["reasoning_config"] == {"enabled": False}
    prompt = seen["messages"][-1]["content"]
    assert "fix the flaky test" in prompt
    assert prompt.endswith("Want me to run the tests again?")
    # Only the reply's end is sent, not the whole of a long answer.
    assert len(prompt) < 6_000


def test_only_a_usable_one_liner_is_kept():
    assert nms.clean_suggestion('{"suggestion": "  Delete the data folder  "}') == "Delete the data folder"
    assert nms.clean_suggestion('```json\n{"suggestion": "\\"Ship it\\""}\n```') == "Ship it"
    assert nms.clean_suggestion('{"suggestion": ""}') is None
    assert nms.clean_suggestion('{"suggestion": "' + "word " * 40 + '"}') is None
    assert nms.clean_suggestion("Sure! Here is what I think you should do next...") is None


def test_a_failed_call_suggests_nothing(monkeypatch):
    def boom(**_kwargs):
        raise TimeoutError("provider down")

    monkeypatch.setattr(nms, "call_llm", boom)
    assert nms.generate_suggestion("do it", "Done.") is None


def test_no_call_without_both_sides_of_the_exchange(monkeypatch):
    monkeypatch.setattr(nms, "call_llm", lambda **_kwargs: (_ for _ in ()).throw(AssertionError("called")))
    assert nms.generate_suggestion("", "Done.") is None
    assert nms.generate_suggestion("do it", "   ") is None
    assert nms.start_next_message_suggestion("do it", None, None, lambda _text: None) is None
