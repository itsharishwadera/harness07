"""The "Anthropic Account" card shows a login made with ``hermes auth add anthropic``.

That command keeps its OAuth login in the credential pool (``manual:hermes_pkce``), not in
``.anthropic_oauth.json``; the card read only the file and env vars, so it kept saying "Sign in"
right after a successful sign-in.
"""

from __future__ import annotations

from hermes_cli.auth import _auth_store_lock, _load_auth_store, _save_auth_store
from hermes_cli.web_server_oauth import _anthropic_oauth_status


def _add_pool_row(**row):
    with _auth_store_lock():
        store = _load_auth_store()
        store.setdefault("credential_pool", {})["anthropic"] = [row]
        _save_auth_store(store)


def test_a_pooled_anthropic_login_shows_as_connected(monkeypatch):
    for var in ("ANTHROPIC_API_KEY", "ANTHROPIC_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"):
        monkeypatch.delenv(var, raising=False)
    assert _anthropic_oauth_status()["logged_in"] is False

    _add_pool_row(id="445d56", label="anthropic-oauth-1", auth_type="oauth", source="manual:hermes_pkce",
                  access_token="sk-ant-oat01-abcdefghijklmnop", refresh_token="r", expires_at_ms=1)

    status = _anthropic_oauth_status()
    assert status["logged_in"] is True
    assert status["source"] == "credential_pool"
    assert "abcdefghijklmnop" not in status["token_preview"], "only a short preview is shown"


def test_a_pooled_api_key_row_is_not_an_account_login(monkeypatch):
    for var in ("ANTHROPIC_API_KEY", "ANTHROPIC_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"):
        monkeypatch.delenv(var, raising=False)
    _add_pool_row(id="k1", label="key", auth_type="api_key", source="manual", access_token="sk-ant-api03-x")

    assert _anthropic_oauth_status()["logged_in"] is False
