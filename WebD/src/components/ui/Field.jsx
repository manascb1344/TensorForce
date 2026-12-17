import React from "react";

const controlClasses =
  "h-10 w-full rounded-md border border-line bg-deep px-3 text-fg " +
  "placeholder:text-muted disabled:opacity-50 disabled:cursor-not-allowed " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const Field = ({
  label,
  htmlFor,
  hint,
  error,
  className = "",
  children,
  ...rest
}) => (
  <div className={`min-w-0 ${className}`.trim()}>
    {label && (
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-secondary">
        {label}
      </label>
    )}
    {children || (
      <input id={htmlFor} className={controlClasses} {...rest} />
    )}
    <div className="min-h-[1lh] pt-1 text-xs text-negative" aria-live="polite">
      {error}
    </div>
    {hint && !error && <p className="pt-1 text-xs text-muted">{hint}</p>}
  </div>
);

export { controlClasses };
export default Field;
