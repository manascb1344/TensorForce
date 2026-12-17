import React from "react";
import Loader from "./Loader";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap " +
  "transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-2 " +
  "focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-50 " +
  "disabled:cursor-not-allowed disabled:pointer-events-none";

const variants = {
  primary:
    "bg-accent text-on-accent hover:opacity-90 active:opacity-80 border border-transparent",
  secondary:
    "bg-raised text-fg border border-line hover:bg-card active:bg-deep",
  ghost:
    "bg-transparent text-secondary border border-transparent hover:bg-raised hover:text-fg active:bg-card",
  danger:
    "bg-negative text-on-negative border border-transparent hover:opacity-90 active:opacity-80",
};

const sizes = {
  sm: "h-9 px-3 text-sm",
  md: "h-10 px-4",
  lg: "h-11 px-6 text-lg",
  landing: "h-11 px-6",
};

const Button = ({
  variant = "primary",
  size = "md",
  as: Component = "button",
  href,
  type = "button",
  loading = false,
  disabled = false,
  className = "",
  children,
  ...rest
}) => {
  const classes = [
    base,
    variants[variant] || variants.primary,
    sizes[size] || sizes.md,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      {loading && <Loader size="sm" className="border-t-accent" />}
      {children}
    </>
  );

  if (Component !== "button") {
    const linkProps =
      href === undefined
        ? {}
        : typeof Component === "string"
        ? { href }
        : { to: href };
    return (
      <Component
        {...linkProps}
        className={`${classes} ${disabled ? "opacity-50 pointer-events-none" : ""}`}
        {...rest}
      >
        {content}
      </Component>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={classes}
      {...rest}
    >
      {content}
    </button>
  );
};

export default Button;
