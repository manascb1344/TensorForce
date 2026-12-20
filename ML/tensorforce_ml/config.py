"""Paths and environment helpers shared across the ML package."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
ML_ROOT = PACKAGE_DIR.parent
DATA_DIR = ML_ROOT / "data"
DEFAULT_MODELS_DIR = ML_ROOT / "models"

DEFAULT_BENCHMARK = "^NSEI"


def env(name: str, default: str | None = None) -> str | None:
    """Read an environment variable, treating empty strings as unset."""
    value = os.getenv(name)
    return value if value not in (None, "") else default


def models_dir() -> Path:
    """Return the configured model directory, honouring MODEL_DIR."""
    return Path(env("MODEL_DIR", str(DEFAULT_MODELS_DIR)))


def load_dotenv_if_available() -> None:
    """Load a local .env file when python-dotenv is installed."""
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    load_dotenv()


@dataclass(frozen=True)
class AlpacaCredentials:
    """Alpaca paper/live API credentials resolved from the environment."""

    api_key: str | None
    api_secret: str | None
    base_url: str = "https://paper-api.alpaca.markets"

    @classmethod
    def from_env(cls) -> "AlpacaCredentials":
        return cls(
            api_key=env("ALPACA_API_KEY") or env("ALPACA_CLIENT_KEY"),
            api_secret=env("ALPACA_API_SECRET") or env("ALPACA_CLIENT_SECRET_KEY"),
            base_url=env("ALPACA_BASE_URL", "https://paper-api.alpaca.markets"),
        )

    def require(self) -> tuple[str, str]:
        if not (self.api_key and self.api_secret):
            raise RuntimeError(
                "ALPACA_API_KEY and ALPACA_API_SECRET (or ALPACA_CLIENT_KEY/"
                "ALPACA_CLIENT_SECRET_KEY) must be set"
            )
        return self.api_key, self.api_secret
