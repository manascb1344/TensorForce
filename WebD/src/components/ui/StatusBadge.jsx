import React from "react";

const states = {
  open: { text: "Market open", tone: "text-positive" },
  closed: { text: "Market closed", tone: "text-secondary" },
};

const StatusBadge = ({ status, className = "" }) => {
  const s = states[status];
  if (!s) return null;

  return (
    <span
      className={`inline-flex items-center gap-2 text-sm font-medium ${s.tone} ${className}`.trim()}
    >
      <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 rounded-full ${status === "open" ? "bg-positive" : "bg-muted"}`}
    />
      {s.text}
    </span>
  );
};

export default StatusBadge;
