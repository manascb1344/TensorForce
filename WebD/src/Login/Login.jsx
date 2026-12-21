import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth0 } from "../auth/AuthProvider";
import BrandMark from "../components/ui/BrandMark";
import Button from "../components/ui/Button";

const Login = () => {
  const { isAuthenticated, isLoading, user, loginWithRedirect, logout } =
    useAuth0();
  const location = useLocation();
  const navigate = useNavigate();
  const from = location.state?.from?.pathname || "/dashboardv2";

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
        <div className="w-full max-w-sm rounded-lg border border-line bg-card p-8">
          {isLoading ? (
            <p className="text-sm text-secondary">Checking your session</p>
          ) : isAuthenticated ? (
            <div className="flex flex-col gap-4">
              {user && (
                <div className="min-w-0">
                  {user.name && (
                    <p className="truncate font-medium text-fg">{user.name}</p>
                  )}
                  {user.email && (
                    <p className="truncate text-sm text-secondary">
                      {user.email}
                    </p>
                  )}
                </div>
              )}
              <Button onClick={() => navigate("/dashboardv2")}>
                Open dashboard
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  logout({
                    logoutParams: { returnTo: window.location.origin },
                  })
                }
              >
                Sign out
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <h1 className="text-xl font-semibold text-fg">
                Sign in to TensorForce
              </h1>
              <Button onClick={() => loginWithRedirect({ appState: { returnTo: from } })}>
                Continue with Auth0
              </Button>
              <Link
                to="/"
                className="text-center text-sm text-secondary transition-colors hover:text-fg"
              >
                Home
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Login;
