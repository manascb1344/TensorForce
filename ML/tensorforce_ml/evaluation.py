"""Pure-NumPy classification evaluation helpers.

These metrics are intentionally dependency-free so they can run in the same
minimal environment as the feature pipeline and are shared by training, tests
and backtests. Probabilities are expected in [0, 1]; labels must be binary.
"""

from __future__ import annotations

import numpy as np

_EPSILON = 1e-15


def _average_ranks(values: np.ndarray) -> np.ndarray:
    """Return 1-based ranks with average ranks for ties."""
    order = np.argsort(values, kind="mergesort")
    sorted_values = values[order]
    ranks = np.empty(values.shape[0], dtype=float)
    start = 0
    while start < sorted_values.shape[0]:
        end = start + 1
        while (
            end < sorted_values.shape[0] and sorted_values[end] == sorted_values[start]
        ):
            end += 1
        average_rank = (start + 1 + end) / 2.0
        ranks[order[start:end]] = average_rank
        start = end
    return ranks


def _validate_inputs(
    y_true: np.ndarray, probabilities: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    labels = np.asarray(y_true, dtype=float).reshape(-1)
    probs = np.asarray(probabilities, dtype=float).reshape(-1)
    if labels.size == 0:
        raise ValueError("labels must not be empty")
    if labels.shape != probs.shape:
        raise ValueError("labels and probabilities must have the same length")
    if not np.isfinite(labels).all() or not np.isfinite(probs).all():
        raise ValueError("labels and probabilities must be finite")
    if not np.isin(labels, [0.0, 1.0]).all():
        raise ValueError("labels must be binary (0 or 1)")
    if (probs < 0.0).any() or (probs > 1.0).any():
        raise ValueError("probabilities must be within [0, 1]")
    return labels, probs


def roc_auc(labels: np.ndarray, probabilities: np.ndarray) -> float | None:
    """Compute ROC-AUC using average ranks (Mann-Whitney U)."""
    labels, probs = _validate_inputs(labels, probabilities)
    positives = labels == 1.0
    n_positive = int(positives.sum())
    n_negative = labels.shape[0] - n_positive
    if n_positive == 0 or n_negative == 0:
        return None
    ranks = _average_ranks(probs)
    auc = (ranks[positives].sum() - n_positive * (n_positive + 1) / 2.0) / (
        n_positive * n_negative
    )
    return float(auc)


def classification_metrics(
    y_true: np.ndarray,
    probabilities: np.ndarray,
    *,
    threshold: float = 0.5,
) -> dict[str, float | int | None]:
    """Return standard binary classification metrics for probabilities."""
    labels, probs = _validate_inputs(y_true, probabilities)
    predictions = (probs >= threshold).astype(float)

    true_positives = float(np.sum((predictions == 1.0) & (labels == 1.0)))
    false_positives = float(np.sum((predictions == 1.0) & (labels == 0.0)))
    false_negatives = float(np.sum((predictions == 0.0) & (labels == 1.0)))
    true_negatives = float(np.sum((predictions == 0.0) & (labels == 0.0)))

    precision = (
        true_positives / (true_positives + false_positives)
        if (true_positives + false_positives) > 0
        else 0.0
    )
    recall = (
        true_positives / (true_positives + false_negatives)
        if (true_positives + false_negatives) > 0
        else 0.0
    )
    specificity = (
        true_negatives / (true_negatives + false_positives)
        if (true_negatives + false_positives) > 0
        else 0.0
    )
    f1 = (
        2.0 * precision * recall / (precision + recall)
        if (precision + recall) > 0
        else 0.0
    )
    positive_rate = float(labels.mean())
    baseline_accuracy = max(positive_rate, 1.0 - positive_rate)
    clipped = np.clip(probs, _EPSILON, 1.0 - _EPSILON)
    log_loss = float(
        -np.mean(labels * np.log(clipped) + (1.0 - labels) * np.log(1.0 - clipped))
    )
    brier = float(np.mean((probs - labels) ** 2))

    return {
        "n_samples": int(labels.shape[0]),
        "accuracy": float(np.mean(predictions == labels)),
        "balanced_accuracy": float((recall + specificity) / 2.0),
        "precision": float(precision),
        "recall": float(recall),
        "f1": float(f1),
        "roc_auc": roc_auc(labels, probs),
        "log_loss": log_loss,
        "brier_score": brier,
        "positive_rate": positive_rate,
        "baseline_accuracy": float(baseline_accuracy),
    }
