"""Windows gateways paused for an update come back before the product builds, like POSIX ones.

The product builds (TUI, web UI, desktop app, Webapp) take minutes on Windows. Resuming the
paused gateways only after them kept every chat surface offline for the whole update. A set of
plain relaunched processes now resumes once the dependencies are prepared; the fleet restart after
the build must then leave those new gateways alone instead of draining them a second time.
"""

from __future__ import annotations

import pytest

from hermes_cli import main as hermes_main
from hermes_cli import update_cmd_posix_pause, update_cmd_windows, update_completion


@pytest.fixture()
def restarted(monkeypatch):
    fresh = {"units": set(), "labels": set(), "pids": set()}
    monkeypatch.setattr(update_cmd_posix_pause, "_RESTARTED", fresh)
    return fresh


@pytest.fixture()
def resume_calls(monkeypatch):
    """Stand-in for the real resume: records the call and relaunches one gateway as PID 9001."""
    calls: list[dict] = []

    def fake_resume(token):
        calls.append(dict(token))
        token["relaunched_profiles"] = ["default"]
        token["relaunched_pids"] = [9001]
        token["profiles"] = {}
        token["resume_needed"] = False

    monkeypatch.setattr(hermes_main, "_resume_windows_gateways_after_update", fake_resume)
    return calls


def _request(**token):
    return {"windows_resume": {"resume_needed": True, "profiles": {"default": 4242}, "unmapped": [], **token}}


@pytest.mark.platforms("windows")
def test_plain_windows_set_resumes_before_the_build(restarted, resume_calls):
    request = _request()

    update_completion._resume_paused_before_build(request)

    assert len(resume_calls) == 1
    assert request["windows_resume"]["resume_needed"] is False
    # The fleet restart after the build skips this PID instead of draining the new gateway.
    assert restarted["pids"] == {9001}


@pytest.mark.parametrize("token", [
    {"services": ["HermesGateway"]},
    {"cold_start_if_installed": True},
    {"cold_start_profiles": {"work": 1}},
])
def test_services_and_cold_starts_still_resume_after_the_build(restarted, resume_calls, token):
    request = _request(**token)

    update_completion._resume_paused_before_build(request)

    assert resume_calls == []
    assert request["windows_resume"]["resume_needed"] is True
    assert restarted["pids"] == set()


@pytest.mark.platforms("windows")
def test_a_partial_early_resume_still_records_what_came_back(restarted, monkeypatch, capsys):
    def failing_resume(token):
        token["relaunched_pids"] = [9001]
        raise RuntimeError("Could not restart every paused Windows gateway: pid 77")

    monkeypatch.setattr(hermes_main, "_resume_windows_gateways_after_update", failing_resume)
    request = _request()

    update_completion._resume_paused_before_build(request)  # never raises: retried after the build

    assert restarted["pids"] == {9001}
    assert request["windows_resume"]["resume_needed"] is True
    assert "retrying after the build" in capsys.readouterr().out


def test_posix_sets_are_not_recorded_by_pid_here(restarted, monkeypatch):
    """POSIX resume records its own units and PIDs; this hook must not add Windows bookkeeping."""
    monkeypatch.setattr(hermes_main, "_resume_windows_gateways_after_update",
                        lambda token: token.update(resume_needed=False, relaunched_pids=[5]))

    update_completion._resume_paused_before_build(_request(platform="posix"))

    assert restarted["pids"] == set()


def test_a_second_verification_keeps_the_first_attempts_relaunches(monkeypatch):
    """The post-build retry verifies only what the early resume left owed; the profiles and PIDs the
    early resume already verified must stay listed for fleet reconciliation."""
    from hermes_cli import gateway_windows

    monkeypatch.setattr(gateway_windows, "_write_start_attestation", lambda *a, **k: None)
    monkeypatch.setattr(update_cmd_windows, "_poll_until_ready",
                        lambda targets, deadline, taken, respawn_window: {("profile", "work"): [9002]})
    token = {"relaunched_profiles": ["default"], "relaunched_pids": [9001], "profiles": {"work": 4343}}

    update_cmd_windows._verify_relaunched_gateways_alive(token, {"work": 4343}, [])

    assert token["relaunched_profiles"] == ["default", "work"]
    assert token["relaunched_pids"] == [9001, 9002]
    assert token["profiles"] == {}
