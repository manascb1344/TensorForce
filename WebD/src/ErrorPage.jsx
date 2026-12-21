import React from "react";
import { Link } from "react-router-dom";
import { useAuth0 } from "./auth/AuthProvider";
import BrandMark from "./components/ui/BrandMark";
import Button from "./components/ui/Button";

const ErrorPage = () => {
  const { isAuthenticated, isLoading } = useAuth0();

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <header className="border-b border-line">
        <div className="container flex h-16 items-center">
          <Link to="/" aria-label="TensorForce home">
            <BrandMark />
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-md flex-col gap-4 text-center">
          <p className="font-mono text-sm text-muted">404</p>
          <h1 className="text-2xl font-semibold text-fg sm:text-3xl">
            Page not found
          </h1>
          <p className="text-secondary">
            The address does not match a page on this site.
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Button as={Link} href="/">
              Home
            </Button>
            {!isLoading &&
              (isAuthenticated ? (
                <Button as={Link} href="/dashboardv2" variant="secondary">
                  Dashboard
                </Button>
              ) : (
                <Button as={Link} href="/login" variant="secondary">
                  Sign in
                </Button>
              ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default ErrorPage;
