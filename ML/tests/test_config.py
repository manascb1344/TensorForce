import sys
import types
from pathlib import Path

import pytest

from tensorforce_ml import config


def test_env_treats_empty_string_as_unset(monkeypatch):
    monkeypatch.delenv("TF_TEST_VALUE", raising=False)
    assert config.env("TF_TEST_VALUE") is None
    monkeypatch.setenv("TF_TEST_VALUE", "")
    assert config.env("TF_TEST_VALUE", "fallback") == "fallback"
    monkeypatch.setenv("TF_TEST_VALUE", "value")
    assert config.env("TF_TEST_VALUE", "fallback") == "value"


def test_models_dir_honours_model_dir(monkeypatch, tmp_path):
    monkeypatch.delenv("MODEL_DIR", raising=False)
    assert config.models_dir() == config.DEFAULT_MODELS_DIR
    monkeypatch.setenv("MODEL_DIR", str(tmp_path))
    assert config.models_dir() == Path(tmp_path)
    monkeypatch.setenv("MODEL_DIR", "")
    assert config.models_dir() == config.DEFAULT_MODELS_DIR


def test_load_dotenv_if_available_calls_dotenv(monkeypatch):
    called = []
    fake = types.ModuleType("dotenv")
    fake.load_dotenv = lambda: called.append(True)
    monkeypatch.setitem(sys.modules, "dotenv", fake)
    config.load_dotenv_if_available()
    assert called == [True]


def test_load_dotenv_if_available_ignores_missing_dependency(monkeypatch):
    monkeypatch.setitem(sys.modules, "dotenv", None)
    assert config.load_dotenv_if_available() is None


def test_alpaca_credentials_aliases_and_require(monkeypatch):
    for name in (
        "ALPACA_API_KEY",
        "ALPACA_API_SECRET",
        "ALPACA_BASE_URL",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("ALPACA_CLIENT_KEY", "client-key")
    monkeypatch.setenv("ALPACA_CLIENT_SECRET_KEY", "client-secret")
    monkeypatch.setenv("ALPACA_BASE_URL", "https://example.test")
    credentials = config.AlpacaCredentials.from_env()
    assert credentials.api_key == "client-key"
    assert credentials.api_secret == "client-secret"
    assert credentials.base_url == "https://example.test"
    assert credentials.require() == ("client-key", "client-secret")

    monkeypatch.delenv("ALPACA_CLIENT_SECRET_KEY")
    credentials = config.AlpacaCredentials.from_env()
    with pytest.raises(RuntimeError, match="ALPACA_API_KEY"):
        credentials.require()
