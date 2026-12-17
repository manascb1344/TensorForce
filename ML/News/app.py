"""Flask sentiment API consumed by the dashboard on port 5050."""
import os
import threading
from datetime import datetime, timedelta

from alpaca_trade_api.rest import REST
from dotenv import find_dotenv, load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from transformers import pipeline

load_dotenv(find_dotenv())

app = Flask(__name__)
CORS(app, origins=os.getenv("SENTIMENT_CORS_ORIGIN", "http://localhost:5173"))

BASE_URL = "https://paper-api.alpaca.markets"
API_KEY = os.getenv("ALPACA_API_KEY")
SECRET_KEY = os.getenv("ALPACA_API_SECRET")
api = REST(key_id=API_KEY, secret_key=SECRET_KEY, base_url=BASE_URL) if API_KEY and SECRET_KEY else None

DEFAULT_SYMBOL = os.getenv("SENTIMENT_SYMBOL", "SPY")
average_sentiment = 0.5
lock = threading.Lock()
_classifier = None


def get_classifier():
    global _classifier
    if _classifier is None:
        _classifier = pipeline(
            "sentiment-analysis",
            model="distilbert-base-uncased-finetuned-sst-2-english",
        )
    return _classifier


def analyze_sentiment(story):
    try:
        classifier = get_classifier()
        sentiment_result = classifier(story.summary)[0]
        label = sentiment_result["label"]
        confidence = float(sentiment_result["score"])
        # Convert confidence to a 0..1 positive-sentiment score.
        score = confidence if label == "POSITIVE" else 1.0 - confidence
        return {
            "headline": story.headline,
            "sentiment": label,
            "score": score,
        }
    except Exception as e:
        return {"error": str(e)}


def calculate_average_sentiment(symbol):
    global average_sentiment
    try:
        if api is None:
            print("Alpaca credentials are not configured; sentiment stays at default")
            return
        current_date = datetime.now()
        six_months_ago = current_date - timedelta(days=180)
        current_date = current_date.strftime("%Y-%m-%d")
        six_months_ago = six_months_ago.strftime("%Y-%m-%d")

        news = api.get_news(symbol, start=six_months_ago, end=current_date)

        total_score = 0
        count = 0

        for story in news:
            result = analyze_sentiment(story)
            if "error" in result:
                print(f"Error analyzing sentiment for {story.headline}: {result['error']}")
                continue
            total_score += result["score"]
            count += 1

        with lock:
            average_sentiment = total_score / count if count > 0 else 0.5
        print(f"Average sentiment updated: {average_sentiment}")
    except Exception as e:
        print(f"Error calculating average sentiment: {e}")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


@app.route("/get_sentiment", methods=["POST"])
def get_sentiment():
    try:
        data = request.get_json(silent=True) or {}
        _symbol = str(data.get("symbol", DEFAULT_SYMBOL)).strip()
        with lock:
            response_data = average_sentiment
        return jsonify(response_data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    threading.Thread(
        target=calculate_average_sentiment, args=(DEFAULT_SYMBOL,), daemon=True
    ).start()
    app.run(
        host=os.getenv("SENTIMENT_HOST", "127.0.0.1"),
        port=int(os.getenv("SENTIMENT_PORT", "5050")),
    )
