import React from "react";
import { Link } from "react-router-dom";
import { useAuth0 } from "../auth/AuthProvider";
import { githubUrl } from "../constants";

const Footer = () => {
  const year = new Date().getFullYear();
  const { isAuthenticated, isLoading } = useAuth0();

  return (
    <footer className="border-t border-line bg-deep">
      <div className="container flex flex-col gap-8 py-12">
        <div className="flex flex-wrap items-start justify-between gap-8">
          <div className="min-w-0">
            <p className="font-semibold text-fg">
              TensorForce <span className="font-light">{year}</span>
            </p>
            <p className="mt-2 max-w-prose text-sm text-secondary">
              Paper trading workspace for ML models
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-6 gap-y-3"
          >
            <Link
              to="/#features"
              className="text-sm text-secondary transition-colors hover:text-fg"
            >
              Features
            </Link>
            <Link
              to="/#workflow"
              className="text-sm text-secondary transition-colors hover:text-fg"
            >
              Workflow
            </Link>
            <Link
              to="/dashboardv2/financials"
              className="text-sm text-secondary transition-colors hover:text-fg"
            >
              Financials
            </Link>
            <Link
              to="/#models"
              className="text-sm text-secondary transition-colors hover:text-fg"
            >
              Models
            </Link>
            <Link
              to="/contact"
              className="text-sm text-secondary transition-colors hover:text-fg"
            >
              Contact
            </Link>
            {!isLoading &&
              (isAuthenticated ? (
                <Link
                  to="/dashboardv2"
                  className="text-sm text-secondary transition-colors hover:text-fg"
                >
                  Dashboard
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="text-sm text-secondary transition-colors hover:text-fg"
                >
                  Sign in
                </Link>
              ))}
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-secondary transition-colors hover:text-fg"
            >
              GitHub
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
