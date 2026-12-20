import numpy as np
import pytest

from tensorforce_ml.evaluation import classification_metrics, roc_auc


def test_classification_metrics_known_values():
    metrics = classification_metrics(
        np.array([1, 0, 1, 0]),
        np.array([0.9, 0.8, 0.4, 0.1]),
    )
    assert metrics["n_samples"] == 4
    assert metrics["accuracy"] == pytest.approx(0.5)
    assert metrics["balanced_accuracy"] == pytest.approx(0.5)
    assert metrics["precision"] == pytest.approx(0.5)
    assert metrics["recall"] == pytest.approx(0.5)
    assert metrics["f1"] == pytest.approx(0.5)
    assert metrics["roc_auc"] == pytest.approx(0.75)
    assert metrics["brier_score"] == pytest.approx(0.255)
    assert metrics["baseline_accuracy"] == pytest.approx(0.5)
    assert np.isfinite(metrics["log_loss"])


def test_classification_metrics_threshold_and_baseline():
    labels = np.array([1, 1, 1, 0])
    probs = np.array([0.9, 0.8, 0.6, 0.2])
    metrics = classification_metrics(labels, probs, threshold=0.85)
    assert metrics["accuracy"] == pytest.approx(0.5)
    assert metrics["baseline_accuracy"] == pytest.approx(0.75)


def test_classification_metrics_perfect_scores():
    metrics = classification_metrics(
        np.array([0, 1, 0, 1]), np.array([0.1, 0.9, 0.2, 0.8])
    )
    assert metrics["accuracy"] == 1.0
    assert metrics["f1"] == 1.0
    assert metrics["roc_auc"] == 1.0


def test_roc_auc_handles_ties_and_single_class():
    assert roc_auc(np.array([0, 1]), np.array([0.5, 0.5])) == pytest.approx(0.5)
    assert roc_auc(np.array([1, 1]), np.array([0.2, 0.8])) is None


@pytest.mark.parametrize(
    "labels, probs",
    [
        (np.array([]), np.array([])),
        (np.array([0, 1]), np.array([0.2])),
        (np.array([0, 2]), np.array([0.2, 0.8])),
        (np.array([0, 1]), np.array([0.2, 1.5])),
        (np.array([0, np.nan]), np.array([0.2, 0.8])),
    ],
)
def test_classification_metrics_rejects_invalid_inputs(labels, probs):
    with pytest.raises(ValueError):
        classification_metrics(labels, probs)
