import React from "react";

const labelFor = (score) => {
  if (score >= 0.6) return "Positive";
  if (score >= 0.4) return "Neutral";
  return "Negative";
};

const SentimentGauge = ({ score, className = "" }) => {
  const valid =
    typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 1;

  return (
    <div className={`min-w-0 ${className}`.trim()}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium text-fg">Sentiment</p>
        <p className="num text-sm text-secondary">
          {valid ? score.toFixed(2) : "n/a"}
        </p>
      </div>
      <div
        role="img"
        aria-label={
          valid
            ? `Sentiment score ${score.toFixed(2)} out of 1, ${labelFor(score)}`
            : "Sentiment score unavailable"
        }
        className="relative mt-2 h-3 overflow-hidden rounded-full bg-deep"
      >
        {valid && (
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-accent"
            style={{ width: `${score * 100}%` }}
          />
        )}
      </div>
      <p className="mt-1 text-xs text-muted">
        {valid ? labelFor(score) : "Sentiment unavailable"}
      </p>
    </div>
  );
};

export default SentimentGauge;
