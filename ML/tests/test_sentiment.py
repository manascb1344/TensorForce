from dataclasses import dataclass
import sys
import types
from types import SimpleNamespace

import pytest

import tensorforce_ml.services.sentiment as sentiment_module
from tensorforce_ml.services.sentiment import SentimentService, create_app, serve


@dataclass
class FakeStory:
    headline: str
    summary: str = ""


class FakeApi:
    def __init__(self, stories):
        self.stories = stories
        self.calls = 0

    def get_news(self, symbol, start=None, end=None):
        self.calls += 1
        return self.stories


def _classifier_factory():
    def classify(text):
        label = "POSITIVE" if "good" in text else "NEGATIVE"
        return [{"label": label, "score": 0.8}]

    return classify


def test_sentiment_scores_positive_and_negative_articles():
    api = FakeApi(
        [
            FakeStory("good earnings"),
            FakeStory("bad guidance"),
            FakeStory(""),
        ]
    )
    service = SentimentService(
        api=api, classifier_factory=_classifier_factory, cache_ttl=300
    )
    score, error = service.score_symbol("SPY")
    assert error is None
    assert score == 0.5
    assert api.calls == 1


def test_sentiment_caches_per_symbol():
    api = FakeApi([FakeStory("good news")])
    service = SentimentService(
        api=api, classifier_factory=_classifier_factory, cache_ttl=300
    )
    first, _ = service.score_symbol("SPY")
    second, _ = service.score_symbol("SPY")
    assert first == second == 0.8
    assert api.calls == 1


def test_sentiment_without_credentials_reports_error():
    service = SentimentService(api_key="", secret_key="")
    score, error = service.score_symbol("SPY")
    assert score is None
    assert "credentials" in error


def test_sentiment_with_no_news_reports_error():
    service = SentimentService(api=FakeApi([]), classifier_factory=_classifier_factory)
    score, error = service.score_symbol("SPY")
    assert score is None
    assert "No analyzable news" in error


def test_analyze_text_ignores_blank_text():
    service = SentimentService(api=FakeApi([]), classifier_factory=_classifier_factory)
    assert service.analyze_text("   ") is None


def test_sentiment_cache_expires(monkeypatch):
    clock = {"now": 100.0}
    monkeypatch.setattr(sentiment_module.time, "monotonic", lambda: clock["now"])
    api = FakeApi([FakeStory("good news")])
    service = SentimentService(
        api=api, classifier_factory=_classifier_factory, cache_ttl=50
    )
    assert service.score_symbol("SPY")[0] == 0.8
    clock["now"] = 120.0
    assert service.score_symbol("SPY")[0] == 0.8
    assert api.calls == 1
    clock["now"] = 200.0
    assert service.score_symbol("SPY")[0] == 0.8
    assert api.calls == 2


def test_sentiment_upstream_error_is_returned():
    class FailingApi:
        def get_news(self, symbol, start=None, end=None):
            raise RuntimeError("alpaca down")

    service = SentimentService(api=FailingApi(), classifier_factory=_classifier_factory)
    score, error = service.score_symbol("SPY")
    assert score is None
    assert "Alpaca news request failed" in error
    assert "alpaca down" in error


def test_sentiment_skips_failed_article_classification():
    def classifier(text):
        if "bad" in text:
            raise RuntimeError("model failed")
        return [{"label": "POSITIVE", "score": 0.9}]

    api = FakeApi([FakeStory("good news"), FakeStory("bad news")])
    service = SentimentService(api=api, classifier_factory=lambda: classifier)
    score, error = service.score_symbol("SPY")
    assert error is None
    assert score == 0.9


def test_analyze_story_combines_headline_and_summary():
    seen = []

    def classifier(text):
        seen.append(text)
        return [{"label": "NEGATIVE", "score": 0.8}]

    service = SentimentService(api=FakeApi([]), classifier_factory=lambda: classifier)
    score = service.analyze_story(
        SimpleNamespace(headline=" Headline ", summary="Summary text")
    )
    assert score == pytest.approx(0.2)
    assert seen == ["Headline Summary text"]


def test_get_api_builds_and_reuses_rest_client(monkeypatch):
    calls = []

    class FakeREST:
        def __init__(self, **kwargs):
            calls.append(kwargs)

    alpaca = types.ModuleType("alpaca_trade_api")
    alpaca.__path__ = []
    rest = types.ModuleType("alpaca_trade_api.rest")
    rest.REST = FakeREST
    alpaca.rest = rest
    monkeypatch.setitem(sys.modules, "alpaca_trade_api", alpaca)
    monkeypatch.setitem(sys.modules, "alpaca_trade_api.rest", rest)

    service = SentimentService(
        api_key="key", secret_key="secret", base_url="https://paper.test"
    )
    first = service._get_api()
    second = service._get_api()
    assert first is second
    assert calls == [
        {
            "key_id": "key",
            "secret_key": "secret",
            "base_url": "https://paper.test",
        }
    ]


def test_load_classifier_uses_transformers_pipeline(monkeypatch):
    marker = object()
    calls = []
    transformers = types.ModuleType("transformers")
    transformers.pipeline = (
        lambda *args, **kwargs: calls.append((args, kwargs)) or marker
    )
    monkeypatch.setitem(sys.modules, "transformers", transformers)
    assert SentimentService._load_classifier() is marker
    assert calls[0][0] == ("sentiment-analysis",)
    assert calls[0][1]["model"] == sentiment_module.DEFAULT_MODEL


def test_create_app_routes_and_serving(monkeypatch):
    calls = []

    class FakeService:
        def score_symbol(self, symbol):
            calls.append(symbol)
            if symbol == "BAD":
                return None, "No data"
            return 0.75, None

    app = create_app(service=FakeService())
    client = app.test_client()
    assert client.get("/health").get_json() == {"status": "ok"}
    response = client.post("/get_sentiment", json={"symbol": " aapl "})
    assert response.status_code == 200
    assert response.data.decode() == "0.75"
    assert calls == ["AAPL"]

    error = client.post("/get_sentiment", json={"symbol": "bad"})
    assert error.status_code == 503
    assert error.get_json() == {"error": "No data"}

    monkeypatch.setenv("SENTIMENT_SYMBOL", "MSFT")
    default_app = create_app(service=FakeService())
    default_client = default_app.test_client()
    default_client.post("/get_sentiment", json={})
    assert calls[-1] == "MSFT"


def test_serve_uses_env(monkeypatch):
    runs = []

    class FakeApp:
        def run(self, host, port):
            runs.append((host, port))

    monkeypatch.setattr(sentiment_module, "create_app", lambda: FakeApp())
    monkeypatch.setenv("SENTIMENT_HOST", "0.0.0.0")
    monkeypatch.setenv("SENTIMENT_PORT", "6060")
    serve()
    assert runs == [("0.0.0.0", 6060)]
