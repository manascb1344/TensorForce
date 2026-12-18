"""Flask sentiment API consumed by the dashboard on port 5050.

Computes a live sentiment score for the requested symbol from recent
Alpaca news headlines and summaries. No hardcoded fallback score is returned:
if credentials are missing or no analyzable news exists, the request fails.
"""
import os
import threading
import time
from datetime import datetime, timedelta

from alpaca_trade_api.rest import REST
from dotenv import find_dotenv, load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from transformers import pipeline

load_dotenv(find_dotenv())

app = Flask(__name__)
CORS(app, origins=os.getenv("SENTIMENT_CORS_ORIGIN", "*"))

BASE_URL = os.getenv("ALPACA_BASE_URL", "https://paper-api.alpaca.markets")
API_KEY = os.getenv("ALPACA_API_KEY") or os.getenv("ALPACA_CLIENT_KEY")
SECRET_KEY = os.getenv("ALPACA_API_SECRET") or os.getenv("ALPACA_CLIENT_SECRET_KEY")
DEFAULT_SYMBOL = os.getenv("SENTIMENT_SYMBOL", "SPY")
MAX_ARTICLES = int(os.getenv("SENTIMENT_MAX_ARTICLES", "50"))
CACHE_TTL_SECONDS = int(os.getenv("SENTIMENT_CACHE_TTL_SECONDS", "300"))

lock = threading.Lock()
_classifier = None
_cache = {}
_api = None


def get_api():
    global _api
    if _api is None:
        if not (API_KEY and SECRET_KEY):
            return None
        _api = REST(key_id=API_KEY, secret_key=SECRET_KEY, base_url=BASE_URL)
    return _api


def get_classifier():
    global _classifier
    if _classifier is None:
        _classifier = pipeline(
            "sentiment-analysis",
            model="distilbert-base-uncased-finetuned-sst-2-english",
        )
    return _classifier


def analyze_sentiment(story):
    classifier = get_classifier()
    text = " ".join(
        part.strip()
        for part in (getattr(story, "headline", ""), getattr(story, "summary", ""))
        if isinstance(part, str) and part.strip()
    )
    if not text:
        return None
    result = classifier(text)[0]
    confidence = float(result["score"])
    return confidence if result["label"] == "POSITIVE" else 1.0 - confidence


def calculate_sentiment(symbol):
    with lock:
        cached = _cache.get(symbol)
        if cached and cached["expires_at"] > time.monotonic():
            return cached["score"], None
    api = get_api()
    if api is None:
        return None, "Alpaca credentials are not configured"
    current_date = datetime.now()
    six_months_ago = current_date - timedelta(days=180)
    try:
        news = api.get_news(
            symbol,
            start=six_months_ago.strftime("%Y-%m-%d"),
            end=current_date.strftime("%Y-%m-%d"),
        )
    except Exception as error:
        return None, f"Alpaca news request failed: {error}"
    total = 0.0
    count = 0
    for story in list(news or [])[:MAX_ARTICLES]:
        try:
            score = analyze_sentiment(story)
        except Exception as error:
            print(f"Error analyzing sentiment for {getattr(story, 'headline', '')}: {error}")
            continue
        if score is None:
            continue
        total += score
        count += 1
    if count == 0:
        return None, "No analyzable news for symbol"
    score = total / count
    with lock:
        _cache[symbol] = {
            "score": score,
            "expires_at": time.monotonic() + CACHE_TTL_SECONDS,
        }
    return score, None


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


@app.route("/get_sentiment", methods=["POST"])
def get_sentiment():
    data = request.get_json(silent=True) or {}
    symbol = str(data.get("symbol", DEFAULT_SYMBOL)).strip().upper() or DEFAULT_SYMBOL
    score, error = calculate_sentiment(symbol)
    if error:
        return jsonify({"error": error}), 503
    return str(score)


if __name__ == "__main__":
    app.run(
        host=os.getenv("SENTIMENT_HOST", "127.0.0.1"),
        port=int(os.getenv("SENTIMENT_PORT", "5050")),
    )
