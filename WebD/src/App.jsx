import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Footer, Navbar, Hero, Features, Product, Workflow, Models, FinalCta } from "./components";

const App = () => {
  const location = useLocation();

  useEffect(() => {
    if (!location.hash) return;
    const el = document.querySelector(location.hash);
    if (el) {
      const reduced =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
    }
  }, [location]);

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Features />
        <Product />
        <Workflow />
        <Models />
        <FinalCta />
      </main>
      <Footer />
    </div>
  );
};

export default App;
