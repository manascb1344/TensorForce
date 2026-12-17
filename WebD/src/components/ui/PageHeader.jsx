import React from "react";

const PageHeader = ({ title, description, actions, className = "" }) => (
  <header
    className={`flex min-w-0 flex-wrap items-end justify-between gap-4 ${className}`.trim()}
  >
    <div className="min-w-0">
      <h1 className="text-2xl font-semibold text-fg">{title}</h1>
      {description && (
        <p className="mt-1 max-w-prose text-sm text-secondary">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);

export default PageHeader;
