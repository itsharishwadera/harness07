"""Suggest the user's next message after a turn (Claude Code's composer ghost text).

One small auxiliary call (task ``next_message_suggestion``, provider fast tier by default, thinking
off, JSON-constrained) reads the user's last message and the agent's reply and guesses what they
will type next. It is its own request and is never written to the conversation, so the session's
cached prompt prefix is untouched. Runs on a daemon thread started after ``message.complete``; a
failure or an unlikely guess yields nothing, never an error the user sees."""

import json
import logging
import threading
from typing import Any, Callable, Optional

from agent.auxiliary_client import call_llm
from utils import is_truthy_value

logger = logging.getLogger(__name__)

TASK = "next_message_suggestion"
# Room for a fenced JSON reply and a reasoning model that thinks despite the disable below, without
# letting a runaway reply bill much.
SUGGESTION_MAX_TOKENS = 256
# A suggestion is one line the user accepts with Tab; anything longer is the model writing an answer.
_MAX_SUGGESTION_CHARS = 120
# What the model sees: the user's ask and the END of the reply, where the offered next step sits.
_USER_INPUT_CHARS = 1_500
_REPLY_INPUT_CHARS = 4_000

_PROMPT = (
    "You predict the next message a user will send to their AI agent. Given the user's last message "
    "and the agent's reply, write the one message the user is most likely to send next, exactly as "
    "they would type it.\n\n"
    "Rules:\n"
    "- 2 to 12 words, an instruction or a question, in the user's voice.\n"
    "- Only follow from the reply: a next step it offered, a check it asked for, an obvious follow-up.\n"
    "- No greetings, thanks, quotes or explanations.\n"
    "- If no next message is clearly likely, the suggestion is an empty string.\n"
    "- Write in the same language as the user's message.\n\n"
    'Reply with JSON only: {"suggestion": "..."}'
)

_RESPONSE_FORMAT = {
    "type": "json_schema",
    "json_schema": {"name": "next_message", "strict": True, "schema": {
        "type": "object", "properties": {"suggestion": {"type": "string"}}, "required": ["suggestion"],
        "additionalProperties": False}},
}

SuggestionCallback = Callable[[str], None]


def _config() -> dict:
    """``auxiliary.next_message_suggestion`` (read-only import: no hermes_cli cycle, no migration writes)."""
    from hermes_cli.config import load_config_readonly
    return ((load_config_readonly() or {}).get("auxiliary") or {}).get(TASK) or {}


def suggestion_enabled() -> bool:
    try:
        return is_truthy_value(_config().get("enabled"), default=True)
    except Exception:
        logger.debug("Failed to read auxiliary.%s.enabled", TASK, exc_info=True)
        return True


def _suggestion_input(user_message: str, reply: str) -> str:
    ask = " ".join(user_message.split())[:_USER_INPUT_CHARS]
    tail = reply.strip()[-_REPLY_INPUT_CHARS:]
    return f"User's last message:\n{ask}\n\nAgent's reply (end):\n{tail}"


def clean_suggestion(raw: str) -> Optional[str]:
    """The suggestion from the model's reply, or None when there is no usable one-liner."""
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text.strip("`").removeprefix("json").strip()
    try:
        value = json.loads(text).get("suggestion", "") if text.startswith("{") else ""
    except (AttributeError, ValueError):
        return None
    suggestion = " ".join(str(value).split()).strip("\"'“”‘’ ")
    if not suggestion or len(suggestion) > _MAX_SUGGESTION_CHARS:
        return None
    return suggestion


def generate_suggestion(user_message: str, reply: str, *, main_runtime: dict | None = None) -> Optional[str]:
    """One aux call; None when disabled, failed, or the model sees no likely next message."""
    if not suggestion_enabled() or not user_message.strip() or not reply.strip():
        return None
    try:
        response = call_llm(
            task=TASK,
            messages=[{"role": "system", "content": _PROMPT},
                      {"role": "user", "content": _suggestion_input(user_message, reply)}],
            # temperature=None: omitted from the wire, so default-only reasoning models accept it.
            max_tokens=SUGGESTION_MAX_TOKENS, temperature=None, main_runtime=main_runtime,
            extra_body={"response_format": _RESPONSE_FORMAT},
            # Thought tokens would bill against the small budget and leave no JSON (title_generator #91927).
            reasoning_config={"enabled": False},
        )
        return clean_suggestion(response.choices[0].message.content or "")
    except Exception as exc:
        # A missed suggestion costs nothing visible: log, never surface.
        logger.info("Next-message suggestion failed: %s", exc)
        logger.debug("Next-message suggestion traceback", exc_info=True)
        return None


def _run(user_message: str, reply: str, main_runtime: dict | None, on_suggestion: SuggestionCallback) -> None:
    suggestion = generate_suggestion(user_message, reply, main_runtime=main_runtime)
    if suggestion:
        try:
            on_suggestion(suggestion)
        except Exception:
            logger.debug("Next-message suggestion callback failed", exc_info=True)


def start_next_message_suggestion(
    user_message: Any, reply: Any, main_runtime: dict | None, on_suggestion: SuggestionCallback,
) -> Optional[threading.Thread]:
    """Start the suggestion thread for a completed turn; None when there is nothing to suggest from.

    The thread copies the caller's contextvars, so the caller binds the session's profile scope first:
    the aux route, its credentials and its config then resolve for the profile whose turn this was."""
    if not isinstance(user_message, str) or not isinstance(reply, str):
        return None
    if not user_message.strip() or not reply.strip() or not suggestion_enabled():
        return None
    from agent.memory_provider import spawn_context_thread
    thread = spawn_context_thread(
        _run, name="next-message-suggestion", args=(user_message, reply, main_runtime, on_suggestion))
    thread.start()
    return thread
