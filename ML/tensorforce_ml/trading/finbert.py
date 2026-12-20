"""FinBERT headline sentiment estimator."""

from __future__ import annotations

LABELS = ("positive", "negative", "neutral")


class FinBertSentiment:
    """Lazy-loaded FinBERT model returning (probability, label)."""

    def __init__(self, model_name: str = "ProsusAI/finbert"):
        self.model_name = model_name
        self._engine = None

    def _load(self):
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        device = "cuda:0" if torch.cuda.is_available() else "cpu"
        tokenizer = AutoTokenizer.from_pretrained(self.model_name)
        model = AutoModelForSequenceClassification.from_pretrained(self.model_name).to(
            device
        )
        return torch, device, tokenizer, model

    def estimate(self, headlines: list[str]) -> tuple[float, str]:
        """Return (probability, label) for a list of headlines."""
        if not headlines:
            return 0.0, "neutral"
        if self._engine is None:
            self._engine = self._load()
        torch, device, tokenizer, model = self._engine
        inputs = tokenizer(
            headlines, return_tensors="pt", padding=True, truncation=True
        ).to(device)
        with torch.no_grad():
            probabilities = torch.softmax(model(**inputs).logits, dim=-1).mean(dim=0)
        index = int(torch.argmax(probabilities))
        return float(probabilities[index]), LABELS[index]
