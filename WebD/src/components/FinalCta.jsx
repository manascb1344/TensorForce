import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";
import Button from "./ui/Button";

const FinalCta = () => {
  const { isAuthenticated, isLoading } = useAuth0();
  const navigate = useNavigate();

  return (
    <section className="container border-t border-line py-20">
      <div className="flex flex-wrap items-center justify-between gap-8">
        <div className="flex min-w-0 max-w-prose flex-col gap-4">
          <h2 className="text-2xl font-semibold text-fg sm:text-3xl">
            Start with a paper portfolio
          </h2>
          <p className="text-secondary">
            Sign in and the simulated account is ready before the first order.
          </p>
        </div>

        <div>
          {!isLoading &&
            (isAuthenticated ? (
              <Button as={Link} href="/dashboardv2">
                Open dashboard
              </Button>
            ) : (
              <Button as={Link} href="/login">
                Sign in
              </Button>
            ))}
        </div>
      </div>
    </section>
  );
};

export default FinalCta;
