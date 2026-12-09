"""Session Plan mode: read-only until the user leaves it (Claude Code's "Plan").

A per-session flag, like the session ``/yolo`` bypass and carried the same way: stored in the session row's
``model_config.plan_mode``, restored on resume, moved on every continuation (compression, ``/branch``) by
``tools.approval_yolo.transfer_session_yolo``. It is per-session on purpose: ``approvals.mode`` is profile
config that cron jobs and messaging share, and a profile-wide read-only switch would silently stall them.

Enforcement is at tool dispatch (``model_tools``), never in the system prompt or ``tools[]``: flipping the
mode mid-conversation must not break the cached prompt prefix. A refused call returns a tool error that
tells the model to present its plan; the user approves it by switching the session out of Plan mode.

The read-only list is an allowlist, so the mode fails closed: any tool not named here (terminal, code
execution, subagents, the browser, memory writes, MCP and plugin tools) is refused while Plan mode is on.
"""

from __future__ import annotations

import logging
import threading
from typing import Optional

logger = logging.getLogger(__name__)

# Tools that only read: files, the web, skills, past sessions, the board, or ask the user.
READ_ONLY_TOOLS = frozenset({
    "clarify",
    "kanban_attachments",
    "kanban_list",
    "kanban_show",
    "read_file",
    "search_files",
    "session_search",
    "skill_view",
    "skills_list",
    "todo_list",
    "vision_analyze",
    "web_extract",
    "web_search",
})

PLAN_MODE_REFUSAL = (
    "Plan mode is on for this session: only read-only tools run ({tools}), so `{tool}` was not run. "
    "Finish investigating, then present your plan to the user and stop. The user approves the plan by "
    "switching the session out of Plan mode; do not try other tools to make the change in the meantime."
)

_lock = threading.Lock()
_session_plan: set[str] = set()


def is_session_plan_enabled(session_key: str) -> bool:
    with _lock:
        return bool(session_key) and session_key in _session_plan


def set_session_plan(session_key: str, enabled: bool) -> None:
    if not session_key:
        return
    with _lock:
        (_session_plan.add if enabled else _session_plan.discard)(session_key)


def toggle_session_plan(session_key: str, enabled: bool, *, persist=None) -> bool:
    """Set Plan mode for *session_key*; returns the new state.

    The write runs before the live change, as for ``/yolo``: a turn restoring in between never revives a
    mode that is being switched off. A failed write only costs the restore, never the live state."""
    if persist is not None:
        try:
            persist(enabled)
        except Exception:
            logger.warning("failed to persist plan_mode=%s for %s", enabled, session_key, exc_info=True)
    set_session_plan(session_key, enabled)
    return enabled


def restore_session_plan(session_key: str, persisted: bool) -> None:
    """Re-arm a stored Plan mode in a fresh process (keyed on the id approvals are checked under)."""
    if session_key and persisted:
        set_session_plan(session_key, True)


def transfer_session_plan(old_key: str, new_key: str) -> None:
    """Move Plan mode when the conversation continues under a new id."""
    if not old_key or not new_key or old_key == new_key:
        return
    with _lock:
        if old_key in _session_plan:
            _session_plan.discard(old_key)
            _session_plan.add(new_key)


def with_session_plan(model_config: Optional[dict], session_key: str) -> Optional[dict]:
    """``model_config`` for a session row being created, carrying a live Plan mode."""
    if not is_session_plan_enabled(session_key):
        return model_config
    return {**(model_config or {}), "plan_mode": True}


def plan_mode_refusal(function_name: str, session_key: str) -> Optional[str]:
    """The refusal for *function_name* when Plan mode holds it back, else ``None``."""
    if function_name in READ_ONLY_TOOLS or not is_session_plan_enabled(session_key):
        return None
    return PLAN_MODE_REFUSAL.format(tool=function_name, tools=", ".join(sorted(READ_ONLY_TOOLS)))
