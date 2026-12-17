"""FinBERT-backed Lumibot strategy that trades per buyer configuration."""
import os
from concurrent.futures import ThreadPoolExecutor

import pymongo
import torch
from alpaca_trade_api import REST
from dotenv import find_dotenv, load_dotenv
from lumibot.brokers import Alpaca
from lumibot.strategies.strategy import Strategy
from timedelta import Timedelta
from transformers import AutoModelForSequenceClassification, AutoTokenizer

load_dotenv(find_dotenv())

device = "cuda:0" if torch.cuda.is_available() else "cpu"

tokenizer = AutoTokenizer.from_pretrained("ProsusAI/finbert")
model = AutoModelForSequenceClassification.from_pretrained("ProsusAI/finbert").to(
    device
)
labels = ["positive", "negative", "neutral"]

BASE_URL = "https://paper-api.alpaca.markets"
API_KEY = os.getenv("ALPACA_API_KEY")
API_SECRET = os.getenv("ALPACA_API_SECRET")


def estimate_sentiment(news):
    """Return (probability, label) for a list of headlines."""
    if not news:
        return 0.0, "neutral"
    inputs = tokenizer(
        news, return_tensors="pt", padding=True, truncation=True
    ).to(device)
    with torch.no_grad():
        logits = model(**inputs).logits
    probs = torch.softmax(logits, dim=-1).mean(dim=0)
    index = int(torch.argmax(probs))
    return float(probs[index]), labels[index]


class MLTrader(Strategy):
    def initialize(
        self,
        symbol: str = "SPY",
        cash_at_risk: float = 0.5,
        api_key: str = None,
        api_secret: str = None,
    ):
        self.symbol = symbol
        self.sleeptime = "24H"
        self.last_trade = None
        self.cash_at_risk = cash_at_risk
        self.api = REST(
            base_url=BASE_URL,
            key_id=api_key or API_KEY,
            secret_key=api_secret or API_SECRET,
        )

    def position_sizing(self):
        cash = self.get_cash()
        last_price = self.get_last_price(self.symbol)
        quantity = round(cash * self.cash_at_risk / last_price, 0)
        return cash, last_price, quantity

    def get_dates(self):
        today = self.get_datetime()
        three_days_prior = today - Timedelta(days=3)
        return today.strftime("%Y-%m-%d"), three_days_prior.strftime("%Y-%m-%d")

    def get_sentiment(self):
        today, three_days_prior = self.get_dates()
        news = self.api.get_news(symbol=self.symbol, start=three_days_prior, end=today)
        headlines = [ev.__dict__["_raw"]["headline"] for ev in news]
        probability, sentiment = estimate_sentiment(headlines)
        return probability, sentiment

    def on_trading_iteration(self):
        cash, last_price, quantity = self.position_sizing()
        probability, sentiment = self.get_sentiment()

        if cash > last_price:
            if sentiment == "positive" and probability > 0.999:
                if self.last_trade == "sell":
                    self.sell_all()
                order = self.create_order(
                    self.symbol,
                    quantity,
                    "buy",
                    type="bracket",
                    take_profit_price=last_price * 1.20,
                    stop_loss_price=last_price * 0.95,
                )
                self.submit_order(order)
                self.last_trade = "buy"
            elif sentiment == "negative" and probability > 0.999:
                if self.last_trade == "buy":
                    self.sell_all()
                order = self.create_order(
                    self.symbol,
                    quantity,
                    "sell",
                    type="bracket",
                    take_profit_price=last_price * 0.8,
                    stop_loss_price=last_price * 1.05,
                )
                self.submit_order(order)
                self.last_trade = "sell"


def run_strategy(api_key, api_secret):
    broker = Alpaca({"API_KEY": api_key, "API_SECRET": api_secret, "PAPER": True})
    strategy = MLTrader(
        name="mlstrat",
        broker=broker,
        parameters={
            "symbol": "SPY",
            "cash_at_risk": 0.5,
            "api_key": api_key,
            "api_secret": api_secret,
        },
    )
    strategy.run()


if __name__ == "__main__":
    mongo_uri = os.getenv("MONGODB_URI")
    if not mongo_uri:
        raise SystemExit("MONGODB_URI is required to load buyer strategies")
    client = pymongo.MongoClient(mongo_uri)
    client_keys = client["models"]["modeldetails"].find_one({"model_id": 1})["buyers"]
    with ThreadPoolExecutor() as executor:
        list(
            executor.map(
                lambda keys: run_strategy(keys["apiKey"], keys["apiSecretKey"]),
                client_keys,
            )
        )
