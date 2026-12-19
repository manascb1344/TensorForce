import React from "react";
import Card from "./Card";
import { currency, percent, signed } from "../../../lib/format";

const Overview = ({ symbol, price, change, changePercent, currency: currencyCode }) => {
	const hasChange = change !== null && change !== undefined && change !== "";
	const hasPercent =
		changePercent !== null && changePercent !== undefined && changePercent !== "";
	const positive = hasChange
		? Number(change) >= 0
		: hasPercent
			? Number(changePercent) >= 0
			: true;
	const hasMovement = hasChange || hasPercent;
	const tone = hasMovement
		? positive
			? "text-positive"
			: "text-negative"
		: "text-secondary";
	const toneSurface = hasMovement
		? positive
			? "border-[color-mix(in_srgb,var(--color-positive)_40%,var(--color-line))] bg-[color-mix(in_srgb,var(--color-positive)_12%,transparent)]"
			: "border-[color-mix(in_srgb,var(--color-negative)_40%,var(--color-line))] bg-[color-mix(in_srgb,var(--color-negative)_12%,transparent)]"
		: "border-line bg-deep";

	return (
		<Card className="flex flex-col gap-4">
			<div className="flex items-center justify-between gap-3">
				<span className="font-mono text-xs font-medium tracking-[0.16em] text-secondary">
					{symbol || "n/a"}
				</span>
				{currencyCode && (
					<span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
						{currencyCode}
					</span>
				)}
			</div>
			<p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
				<span className="num font-mono text-4xl font-semibold leading-none tracking-tight text-fg xl:text-[2.75rem]">
					{price === null || price === undefined || price === ""
						? "n/a"
						: currency(price, { currency: currencyCode || "USD" })}
				</span>
			</p>
			<p
				className={`inline-flex w-fit max-w-full flex-wrap items-baseline rounded-md border px-2.5 py-1 font-mono text-sm font-medium ${tone} ${toneSurface}`}
			>
				{hasChange ? signed(change, { currency: currencyCode || "USD" }) : "n/a"}
				{hasPercent && (
					<span className="ml-2">
						({percent(changePercent / 100, { signed: true })})
					</span>
				)}
			</p>
		</Card>
	);
};

export default Overview;
