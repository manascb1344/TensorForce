import React from "react";

const SplitBar = ({ label, parts, className = "" }) => {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  const safeTotal = total > 0 ? total : 1;

  return (
    <div className={`min-w-0 ${className}`.trim()}>
      {label && <p className="mb-2 text-sm font-medium text-fg">{label}</p>}
      <div
        role="img"
        aria-label={
          label
            ? `${label}: ${parts.map((p) => `${p.label} ${p.value.toLocaleString()}`).join(", ")}`
            : parts.map((p) => p.label).join(", ")
        }
        className="flex h-3 overflow-hidden rounded-full bg-deep"
      >
        {parts.map((p, i) => (
          <div
            key={p.label ?? i}
            className={p.className || (i === 0 ? "bg-accent" : "bg-raised")}
            style={{ width: `${(p.value / safeTotal) * 100}%` }}
          />
        ))}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        {parts.map((p, i) => (
          <div key={p.label ?? i} className="flex items-center gap-2">
            <dt className="text-secondary">{p.label}</dt>
            <dd className="num font-medium text-fg">
              {p.value.toLocaleString()}
              {total > 0 && (
                <span className="text-muted">
                  {" "}
                  ({((p.value / total) * 100).toFixed(0)}%)
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export default SplitBar;
