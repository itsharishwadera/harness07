"""harness07 ships with the Nous free tier off.

With no provider configured, upstream Hermes falls back to a free Nous identity on ``nous/welcome``
and keeps a "Nous · Sign in" chip on screen. harness07 does not offer Nous: a fresh install sets
nothing up and falls back to no model, and a free-tier identity left on disk by an older install is
neither used nor shown. ``nous.guest: true`` in config.yaml still turns the tier on.
"""

from __future__ import annotations

import pytest

import tui_gateway.server as srv
from hermes_cli import anon_auth
from hermes_constants import get_hermes_home
from tests.hermes_cli.anon_portal import as_local_desktop_backend, claimed_trial, install_portal

pytestmark = pytest.mark.shipped_defaults


def _status() -> dict:
    return srv._methods["free_tier.status"](1, {})["result"]


def test_a_fresh_install_has_no_free_tier():
    assert anon_auth.guest_allowed() is False
    assert anon_auth.trial_model() == ""


def test_a_free_tier_left_by_an_older_install_is_neither_used_nor_shown(tmp_path, monkeypatch):
    install_portal(monkeypatch, tmp_path)
    as_local_desktop_backend(monkeypatch)
    config = get_hermes_home() / "config.yaml"
    config.write_text("nous:\n  guest: true\n", encoding="utf-8")
    claimed_trial(monkeypatch)
    assert _status()["available"] is True

    config.unlink()  # back to what harness07 ships

    status = _status()
    assert status["has_guest"] is False, "no Nous Sign in chip"
    assert status["available"] is False and status["enabled"] is False
    assert anon_auth.trial_model() == ""
