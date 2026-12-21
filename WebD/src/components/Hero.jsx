import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth0 } from "../auth/AuthProvider";
import Button from "./ui/Button";

const Hero = () => {
  const { isAuthenticated, isLoading } = useAuth0();
  const navigate = useNavigate();
  const location = useLocation();

  const openDashboard = () => {
    if (isAuthenticated) {
      navigate("/dashboardv2");
    } else {
      navigate("/login", {
        state: { from: { pathname: "/dashboardv2" } },
      });
    }
  };

  const exploreFeatures = () => {
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById("features")
      ?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
  };

  return (
    <section id="home" className="container">
      <div className="grid items-center gap-10 py-16 lg:grid-cols-2 lg:gap-16 lg:py-20">
        <div className="flex min-w-0 flex-col gap-6">
          <h1 className="text-3xl font-semibold leading-tight text-fg sm:text-4xl lg:text-5xl">
            Run your models on a paper desk
          </h1>
          <p className="max-w-prose text-secondary">
            Review ML signals, check financials, and place paper trades in one
            workspace.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {!isLoading && (
              <Button size="landing" onClick={openDashboard} data-landing-dashboard="true">
                Open dashboard
              </Button>
            )}
            <Button size="landing" variant="secondary" onClick={exploreFeatures} data-landing-explore="true">
              Explore features
            </Button>
          </div>
        </div>

        <div className="min-w-0">
          <picture className="block">
            <source
              srcSet="/hero-dashboard-720.webp 720w, /hero-dashboard-960.webp 960w, /hero-dashboard.webp 1440w"
              sizes="(min-resolution: 1.5dppx) calc(100vw - 32px), 1440px"
              type="image/webp"
            />
            <img
              src="/hero-dashboard.png"
              alt="TensorForce dashboard showing portfolio chart and quick trade"
              width={1440}
              height={900}
              fetchpriority="high"
              className="h-auto w-full rounded-lg border border-line"
            />
          </picture>
        </div>
      </div>
    </section>
  );
};

export default Hero;
