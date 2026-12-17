import React from "react";
import Loader from "./Loader";

const tones = {
  neutral: "bg-card border-line text-secondary",
  positive: "bg-card border-line text-positive",
  negative: "bg-card border-line text-negative",
};

const StateMessage = ({
  state = "empty",
  title,
  message,
  onRetry,
  retryLabel = "Try again",
  className = "",
}) => {
  const tone = tones[state] || tones.neutral;
  const defaultTitle = state === "loading" ? "Loading" : state === "error" ? "Something went wrong" : "Nothing here yet";

  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={`flex flex-col items-center justify-center gap-2 rounded-lg border p-8 text-center ${tone} ${className}`.trim()}
    >
      {state === "loading" && <Loader />}
      <p className="font-medium text-fg">{title || defaultTitle}</p>
      {message && (
        <p className="max-w-prose text-sm text-secondary">{message}</p>
      )}
      {state === "error" && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 inline-flex h-10 items-center justify-center rounded-md border border-line bg-raised px-4 text-sm font-medium text-fg transition-colors duration-150 ease-out hover:bg-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
};

export default StateMessage;
