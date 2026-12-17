import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(error, info);
  }

  handleReset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    const { children, fallback } = this.props;

    if (!error) return children;
    if (fallback) return fallback;

    return (
      <div
        role="alert"
        className="flex min-h-[240px] flex-col items-center justify-center gap-2 rounded-lg border border-line bg-card p-8 text-center"
      >
        <p className="font-medium text-fg">Something went wrong</p>
        <p className="max-w-prose text-sm text-secondary">
          An unexpected error occurred while rendering this section.
        </p>
        {import.meta.env.DEV && error?.message ? (
          <p className="max-w-prose text-xs text-muted">{error.message}</p>
        ) : null}
        <button
          type="button"
          onClick={this.handleReset}
          className="mt-2 inline-flex h-10 items-center justify-center rounded-md border border-line bg-raised px-4 text-sm font-medium text-fg transition-colors duration-150 ease-out hover:bg-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Try again
        </button>
      </div>
    );
  }
}

export default ErrorBoundary;
