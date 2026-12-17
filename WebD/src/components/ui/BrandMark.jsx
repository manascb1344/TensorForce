import React from "react";

const BrandMark = ({ compact = false, className = "" }) => {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg
        aria-hidden="true"
        focusable="false"
        width="28"
        height="30"
        viewBox="0 0 28 30"
        fill="none"
      >
        <path
          d="M14 1.5 25.5 8v14L14 28.5 2.5 22V8L14 1.5Z"
          style={{ stroke: "var(--color-accent)", strokeWidth: 1.6, fill: "none" }}
        />
        <path
          d="M14 8.5 20 12v6.5L14 22 8 18.5V12l6-3.5Z"
          style={{ stroke: "var(--color-secondary)", strokeWidth: 1.2, fill: "none" }}
        />
        <path
          d="M14 1.5v7M25.5 8l-5.5 4M14 22l6-3.5M2.5 8l5.5 4M14 28.5V22"
          style={{ stroke: "var(--color-muted)", strokeWidth: 1 }}
        />
      </svg>
      {!compact && (
        <span
          className="text-fg"
          style={{ fontSize: "var(--text-lg)", letterSpacing: "0.01em" }}
        >
          <span style={{ fontWeight: 600 }}>Tensor</span>
          <span style={{ fontWeight: 300 }}>Force</span>
        </span>
      )}
    </span>
  );
};

export default BrandMark;
