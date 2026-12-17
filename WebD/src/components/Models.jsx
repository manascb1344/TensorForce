import React from "react";
import { Link } from "react-router-dom";
import Button from "./ui/Button";

const Models = () => (
  <section id="models" className="bg-deep py-20">
    <div className="container flex flex-wrap items-end justify-between gap-8">
      <div className="flex min-w-0 max-w-prose flex-col gap-4">
        <h2 className="text-2xl font-semibold text-fg sm:text-3xl">
          Model marketplace
        </h2>
        <p className="text-secondary">
          Browse prediction models published by other traders, or contribute a
          trained model of your own to the shop.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button as={Link} href="/dashboardv2/shop">
          Open shop
        </Button>
        <Button as={Link} href="/dashboardv2/contribute" variant="secondary">
          Contribute a model
        </Button>
      </div>
    </div>
  </section>
);

export default Models;
