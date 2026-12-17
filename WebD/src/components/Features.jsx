import React from "react";
import { features } from "../constants";

const Features = () => (
  <section id="features" className="container border-t border-line py-20">
    <h2 className="text-2xl font-semibold text-fg sm:text-3xl">
      Built for signal to order
    </h2>

    <ul className="mt-10 grid gap-8 md:grid-cols-3">
      {features.map(({ id, icon: Icon, title, content }) => (
        <li key={id} className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2">
            <Icon size={18} className="shrink-0 text-secondary" aria-hidden="true" />
            <h3 className="text-lg font-medium text-fg">{title}</h3>
          </div>
          <p className="text-sm text-secondary">{content}</p>
        </li>
      ))}
    </ul>
  </section>
);

export default Features;
