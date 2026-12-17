import React from "react";
import { Link } from "react-router-dom";
import { productCapabilities } from "../constants";
import Button from "./ui/Button";

const Product = () => (
  <section id="product" className="bg-deep py-20">
    <div className="container grid gap-10 lg:grid-cols-[1fr_minmax(0,1.2fr)] lg:gap-16">
      <div className="flex min-w-0 flex-col gap-4">
        <h2 className="text-2xl font-semibold text-fg sm:text-3xl">
          Research before the trade
        </h2>
        <p className="max-w-prose text-secondary">
          Every section of the dashboard points at the same question: is this
          signal worth an order. The workspace keeps the evidence in one place.
        </p>
        <div className="mt-2 flex flex-wrap gap-3">
          <Button as={Link} href="/dashboardv2/financials" variant="secondary">
            Open financials
          </Button>
          <Button as={Link} href="/dashboardv2/news" variant="ghost">
            News feed
          </Button>
        </div>
      </div>

      <ul className="grid gap-6 sm:grid-cols-2">
        {productCapabilities.map(({ id, icon: Icon, title, content }) => (
          <li key={id} className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center gap-2">
              <Icon size={18} className="shrink-0 text-secondary" aria-hidden="true" />
              <h3 className="font-medium text-fg">{title}</h3>
            </div>
            <p className="text-sm text-secondary">{content}</p>
          </li>
        ))}
      </ul>
    </div>
  </section>
);

export default Product;
