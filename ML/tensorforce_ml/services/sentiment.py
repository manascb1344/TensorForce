"""Sentiment analysis service backed by Alpaca news and DistilBERT."""

from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta
from typing import Callable

from ..config import env

DEFAULT_MODEL = "distilbert-base-uncased-finetuned-sst-2-english"


class SentimentService:
    """Score a symbol's recent news headlines in [-1, 1] with caching."""

    def __init__(
        self,
        *,
        api_key: str | None = None,
        secret_key: str | None = None,
        base_url: str | None = None,
        max_articles: int = 50,
        cache_ttl: int = 300,
        api: object | None = None,
        classifier_factory: Callable[[], Callable] | None = None,
    ):
        self.api_key = (
            api_key
            if api_key is not None
            else (env("ALPACA_API_KEY") or env("ALPACA_CLIENT_KEY"))
        )
        self.secret_key = (
            secret_key
            if secret_key is not None
            else (env("ALPACA_API_SECRET") or env("ALPACA_CLIENT_SECRET_KEY"))
        )
        self.base_url = base_url or env(
            "ALPACA_BASE_URL", "https://paper-api.alpaca.markets"
        )
        self.max_articles = max_articles
        self.cache_ttl = cache_ttl
        self._api = api
        self._classifier_factory = classifier_factory or self._load_classifier
        self._classifier: Callable | None = None
        self._cache: dict[str, tuple[float, float]] = {}
        self._lock = threading.Lock()

    @staticmethod
    def _load_classifier() -> Callable:
        from transformers import pipeline

        return pipeline("sentiment-analysis", model=DEFAULT_MODEL)

    def _get_classifier(self) -> Callable:
        with self._lock:
            if self._classifier is None:
                self._classifier = self._classifier_factory()
            return self._classifier

    def _get_api(self) -> object | None:
        if self._api is None:
            if not (self.api_key and self.secret_key):
                return None
            from alpaca_trade_api.rest import REST

            self._api = REST(
                key_id=self.api_key,
                secret_key=self.secret_key,
                base_url=self.base_url,
            )
        return self._api

    def analyze_text(self, text: str) -> float | None:
        text = (text or "").strip()
        if not text:
            return None
        result = self._get_classifier()(text)[0]
        confidence = float(result["score"])
        return confidence if result["label"] == "POSITIVE" else 1.0 - confidence

    def analyze_story(self, story: object) -> float | None:
        parts = (
            getattr(story, "headline", ""),
            getattr(story, "summary", ""),
        )
        text = " ".join(
            part.strip() for part in parts if isinstance(part, str) and part.strip()
        )
        return self.analyze_text(text)

    def score_symbol(self, symbol: str) -> tuple[float | None, str | None]:
        now = time.monotonic()
        with self._lock:
            cached = self._cache.get(symbol)
            if cached and cached[1] > now:
                return cached[0], None

        api = self._get_api()
        if api is None:
            return None, "Alpaca credentials are not configured"

        end = datetime.now()
        start = end - timedelta(days=180)
        try:
            news = api.get_news(
                symbol,
                start=start.strftime("%Y-%m-%d"),
                end=end.strftime("%Y-%m-%d"),
            )
        except Exception as error:  # noqa: BLE001 - upstream boundary
            return None, f"Alpaca news request failed: {error}"

        total = 0.0
        count = 0
        for story in list(news or [])[: self.max_articles]:
            try:
                score = self.analyze_story(story)
            except Exception as error:  # noqa: BLE001 - skip bad article
                print(
                    f"Error analyzing sentiment for "
                    f"{getattr(story, 'headline', '')}: {error}"
                )
                continue
            if score is None:
                continue
            total += score
            count += 1

        if count == 0:
            return None, "No analyzable news for symbol"
        score = total / count
        with self._lock:
            self._cache[symbol] = (score, time.monotonic() + self.cache_ttl)
        return score, None


def create_app(service: SentimentService | None = None):
    """Build the Flask app exposing /health and /get_sentiment."""
    from flask import Flask, jsonify, request
    from flask_cors import CORS

    app = Flask(__name__)
    CORS(app, origins=env("SENTIMENT_CORS_ORIGIN", "*"))
    service = service or SentimentService(
        max_articles=int(env("SENTIMENT_MAX_ARTICLES", "50")),
        cache_ttl=int(env("SENTIMENT_CACHE_TTL_SECONDS", "300")),
    )
    default_symbol = env("SENTIMENT_SYMBOL", "SPY")

    @app.get("/health")
    def health():
        return jsonify({"status": "ok"})

    @app.post("/get_sentiment")
    def get_sentiment():
        payload = request.get_json(silent=True) or {}
        symbol = (
            str(payload.get("symbol", default_symbol)).strip().upper() or default_symbol
        )
        score, error = service.score_symbol(symbol)
        if error:
            return jsonify({"error": error}), 503
        return str(score)

    return app


def serve() -> None:
    """Run the sentiment service using SENTIMENT_HOST/SENTIMENT_PORT."""
    app = create_app()
    app.run(
        host=env("SENTIMENT_HOST", "127.0.0.1"),
        port=int(env("SENTIMENT_PORT", "5050")),
    )
