"""PyTorch LSTM direction model used by the experimental Lumibot strategy."""

from __future__ import annotations

import numpy as np

LOOKBACK = 50


def build_sequences(
    closes: np.ndarray, lookback: int = LOOKBACK
) -> tuple[np.ndarray, np.ndarray]:
    """Turn close prices into normalised windows and next-day up labels."""
    values = np.asarray(closes, dtype=np.float32).reshape(-1)
    if len(values) <= lookback:
        return np.empty((0, lookback, 1)), np.empty((0,))
    windows, labels = [], []
    for index in range(lookback, len(values)):
        history = values[index - lookback : index]
        base = history[0] if history[0] else 1.0
        windows.append(history / base - 1.0)
        labels.append(1.0 if values[index] > values[index - 1] else 0.0)
    return (
        np.asarray(windows, dtype=np.float32)[..., None],
        np.asarray(labels, dtype=np.float32),
    )


def latest_sequence(closes: np.ndarray, lookback: int = LOOKBACK) -> np.ndarray:
    """Return the inference window ending at the most recent close."""
    values = np.asarray(closes, dtype=np.float32).reshape(-1)
    if len(values) < lookback:
        return np.empty((0, lookback, 1), dtype=np.float32)
    history = values[-lookback:]
    base = history[0] if history[0] else 1.0
    return (history / base - 1.0).astype(np.float32)[None, :, None]


def build_model(hidden_size: int = 64, num_layers: int = 2):
    import torch.nn as nn

    class LSTMModel(nn.Module):
        def __init__(self) -> None:
            super().__init__()
            self.hidden_size = hidden_size
            self.num_layers = num_layers
            self.lstm = nn.LSTM(1, hidden_size, num_layers, batch_first=True)
            self.head = nn.Linear(hidden_size, 1)

        def forward(self, x):
            out, _ = self.lstm(x)
            return self.head(out[:, -1, :])

    return LSTMModel()


def train_model(X: np.ndarray, y: np.ndarray, *, epochs: int = 10):
    """Train the LSTM and return it in eval mode on CPU."""
    import torch
    import torch.nn as nn

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    model = build_model().to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    criterion = nn.BCEWithLogitsLoss()
    features = torch.tensor(X, dtype=torch.float32).to(device)
    targets = torch.tensor(y, dtype=torch.float32).reshape(-1, 1).to(device)
    for _ in range(epochs):
        optimizer.zero_grad()
        loss = criterion(model(features), targets)
        loss.backward()
        optimizer.step()
    model.eval()
    return model
