import React from "react";

const sizes = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-8 w-8 border-[3px]",
};

const Loader = ({ size = "md", label = "Loading", className = "" }) => (
  <span
    role="status"
    aria-label={label}
    className={`inline-block animate-spin rounded-full border-solid border-line border-t-accent ${sizes[size] || sizes.md} ${className}`.trim()}
  />
);

export default Loader;
