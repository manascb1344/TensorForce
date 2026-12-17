import React from "react";
import { workflowSteps } from "../constants";

const Workflow = () => (
  <section id="workflow" className="container border-t border-line py-20">
    <h2 className="text-2xl font-semibold text-fg sm:text-3xl">
      From symbol to paper order
    </h2>

    <ol className="mt-10 grid gap-8 md:grid-cols-3">
      {workflowSteps.map(({ id, title, content }) => (
        <li key={id} className="flex min-w-0 flex-col gap-2 border-t border-line pt-6">
          <span className="font-mono text-sm text-muted">{id}</span>
          <h3 className="text-lg font-medium text-fg">{title}</h3>
          <p className="text-sm text-secondary">{content}</p>
        </li>
      ))}
    </ol>
  </section>
);

export default Workflow;
