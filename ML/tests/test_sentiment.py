from dataclasses import dataclass

from tensorforce_ml.services.sentiment import SentimentService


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
