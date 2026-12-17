"""Experimental PyTorch LSTM paper-trading strategy (Lumibot)."""
import os
from datetime import datetime

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from alpaca_trade_api.rest import REST
from dotenv import find_dotenv, load_dotenv
from lumibot.backtesting import YahooDataBacktesting
from lumibot.strategies.strategy import Strategy
from torch.utils.data import DataLoader, TensorDataset
import yfinance as yf

load_dotenv(find_dotenv())

API_KEY = os.getenv("ALPACA_API_KEY")
API_SECRET = os.getenv("ALPACA_API_SECRET")
BASE_URL = "https://paper-api.alpaca.markets"
ALPACA_CREDS = {"API_KEY": API_KEY, "API_SECRET": API_SECRET, "PAPER": True}

device = "cuda:0" if torch.cuda.is_available() else "cpu"


class LSTMModel(nn.Module):
    def __init__(self, input_size, hidden_size, num_layers, output_size):
        super(LSTMModel, self).__init__()
        self.hidden_size = hidden_size
        self.num_layers = num_layers
        self.lstm = nn.LSTM(input_size, hidden_size, num_layers, batch_first=True)
        self.fc = nn.Linear(hidden_size, output_size)

    def forward(self, x):
        h0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(device)
        c0 = torch.zeros(self.num_layers, x.size(0), self.hidden_size).to(device)
        out, _ = self.lstm(x, (h0, c0))
        return self.fc(out[:, -1, :])


class MLTrader(Strategy):
    def initialize(
        self,
        symbol: str = "SPY",
        lookback_window: int = 50,
        cash_at_risk: float = 0.5,
    ):
        self.symbol = symbol
        self.sleeptime = "12H"
        self.lookback_window = lookback_window
        self.cash_at_risk = cash_at_risk
        self.last_trade = None
        self.api = REST(
            base_url=BASE_URL, key_id=API_KEY, secret_key=API_SECRET
        )

    def preprocess_data(self, df):
        df = df.copy()
        df["returns"] = df["Close"].pct_change()
        df["target"] = np.where(df["returns"].shift(-1) > 0, 1, 0)
        return df.dropna()

    def create_sequences(self, data):
        xs, ys = [], []
        for i in range(self.lookback_window, len(data)):
            xs.append(data[i - self.lookback_window : i])
            ys.append(data[i])
        return np.array(xs), np.array(ys)

    def train_lstm(self, train_loader):
        model = LSTMModel(
            input_size=1, hidden_size=64, num_layers=2, output_size=1
        ).to(device)
        criterion = nn.MSELoss()
        optimizer = torch.optim.Adam(model.parameters(), lr=0.001)

        for _ in range(10):
            for sequences, targets in train_loader:
                sequences = sequences.to(device).float()
                targets = targets.to(device).float()
                outputs = model(sequences)
                loss = criterion(outputs, targets)
                optimizer.zero_grad()
                loss.backward()
                optimizer.step()
        return model

    def on_trading_iteration(self):
        start_date = datetime.now() - pd.DateOffset(years=1)
        end_date = datetime.now()
        df = yf.download(self.symbol, start=start_date, end=end_date)
        if df.empty:
            return
        df = self.preprocess_data(df)

        X, y = self.create_sequences(df["Close"].values.reshape(-1, 1))
        if len(X) < 10:
            return
        split = int(0.8 * len(X))
        if split == 0 or len(X) - split == 0:
            return

        train_dataset = TensorDataset(
            torch.tensor(X[:split], dtype=torch.float32),
            torch.tensor(y[:split], dtype=torch.float32),
        )
        train_loader = DataLoader(train_dataset, batch_size=64, shuffle=False)
        model = self.train_lstm(train_loader)

        last_sequence = (
            torch.tensor(X[-1], dtype=torch.float32)
            .view(1, X.shape[1], 1)
            .to(device)
        )
        model.eval()
        with torch.no_grad():
            pred = float(model(last_sequence).item())

        cash = self.get_cash()
        last_price = self.get_last_price(self.symbol)
        if not last_price or last_price <= 0:
            return
        quantity = round(cash * self.cash_at_risk / last_price, 0)
        if quantity <= 0:
            return

        if pred > 0.5 and self.last_trade != "buy":
            order = self.create_order(self.symbol, quantity, "buy")
            self.submit_order(order)
            self.last_trade = "buy"
        elif pred <= 0.5 and self.last_trade != "sell":
            order = self.create_order(self.symbol, quantity, "sell")
            self.submit_order(order)
            self.last_trade = "sell"


if __name__ == "__main__":
    strategy = MLTrader(
        name="LSTM Trading Strategy",
        parameters={
            "symbol": "AAPL",
            "lookback_window": 50,
            "cash_at_risk": 0.5,
        },
    )
    strategy.backtest(
        YahooDataBacktesting, datetime(2020, 1, 1), datetime(2023, 12, 31)
    )
