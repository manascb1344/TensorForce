import React from "react";

const W = 640;
const H = 240;
const PAD = { top: 16, right: 16, bottom: 12, left: 16 };

const LineChart = ({ data, valueLabel = "Value", xLabel = "Date", className = "" }) => {
  const points = (data || []).filter(
    (d) => d && Number.isFinite(Number(d.value))
  );

  const values = points.map((d) => Number(d.value));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const x = (i) =>
    PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v) => PAD.top + innerH - ((v - min) / range) * innerH;

  const path = points.map((d, i) => `${x(i)},${y(d.value)}`).join(" ");
  const area = points.length > 1
    ? `${PAD.left},${PAD.top + innerH} ${path} ${x(points.length - 1)},${PAD.top + innerH}`
    : null;

  const gridValues = Array.from({ length: 5 }, (_, i) => min + (range * i) / 4);

  const first = points[0];
  const last = points[points.length - 1];

  const summary = points.length
    ? `Line chart of ${valueLabel} over ${xLabel}: ${points.length} points, from ${first.label ?? first.value} to ${last.label ?? last.value}. Lowest ${min.toLocaleString()}, highest ${max.toLocaleString()}.`
    : "No data available";

  return (
    <figure className={`min-w-0 ${className}`.trim()}>
      {points.length > 1 ? (
        <>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={summary}
            className="w-full h-auto"
          >
            {gridValues.map((v, i) => (
              <line
                key={i}
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--color-line)"
                strokeWidth="1"
              />
            ))}
            <polyline
              points={area}
              fill="var(--color-accent)"
              fillOpacity="0.12"
              stroke="none"
            />
            <polyline
              points={path}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
          <div className="mt-1 flex items-baseline justify-between text-xs text-muted">
            <span className="num">
              {valueLabel} {min.toLocaleString()} to {max.toLocaleString()}
            </span>
            <span>
              {xLabel}: {first.label ?? ""} to {last.label ?? ""}
            </span>
          </div>
        </>
      ) : (
        <p className="rounded-lg border border-line bg-card p-8 text-center text-sm text-secondary">
          Not enough data to draw a line
        </p>
      )}
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
};

export default LineChart;
