"""An API key or token is saved without the spaces around it, and never with one inside: a space inside
means something was copied along with the key (a provider's key list shows its creation time beside
it), and every request would then be refused as unauthorized."""

import pytest

from hermes_cli.config import save_env_value

KEY = "nvapi-" + "A1b2C3d4" * 8


@pytest.fixture
def env_file(tmp_path, monkeypatch):
    monkeypatch.setenv("HERMES_HOME", str(tmp_path))
    return tmp_path / ".env"


def _saved(env_file, name):
    lines = [line for line in env_file.read_text(encoding="utf-8").splitlines() if line.startswith(f"{name}=")]
    return lines[0].split("=", 1)[1].strip("\"'") if lines else None


def test_a_key_with_text_copied_after_it_is_refused_and_not_saved(env_file):
    with pytest.raises(ValueError, match="never contains a space") as refused:
        save_env_value("NVIDIA_API_KEY", f"{KEY}10:49 AM", env_path=env_file)

    assert KEY not in str(refused.value)
    assert not env_file.exists() or _saved(env_file, "NVIDIA_API_KEY") is None


def test_spaces_around_a_key_are_trimmed(env_file):
    save_env_value("NVIDIA_API_KEY", f"  {KEY}\t", env_path=env_file)
    save_env_value("TELEGRAM_BOT_TOKEN", " 123:abc ", env_path=env_file)

    assert _saved(env_file, "NVIDIA_API_KEY") == KEY
    assert _saved(env_file, "TELEGRAM_BOT_TOKEN") == "123:abc"


def test_values_that_may_hold_spaces_are_left_alone(env_file):
    save_env_value("SUDO_PASSWORD", "correct horse battery", env_path=env_file)
    save_env_value("GOOGLE_APPLICATION_CREDENTIALS", "/home/me/My Keys/sa.json", env_path=env_file)

    assert _saved(env_file, "SUDO_PASSWORD") == "correct horse battery"
    assert _saved(env_file, "GOOGLE_APPLICATION_CREDENTIALS") == "/home/me/My Keys/sa.json"
