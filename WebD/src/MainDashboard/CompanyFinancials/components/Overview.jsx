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
	const tone = hasChange || hasPercent ? (positive ? "text-positive" : "text-negative") : "text-secondary";

	return (
		<Card className="flex min-h-[120px] flex-col justify-center">
			<div className="flex min-w-0 flex-wrap items-baseline justify-between gap-3">
				<div className="min-w-0">
					<p className="font-mono text-sm text-secondary">{symbol || "n/a"}</p>
					<p className="mt-1 flex items-baseline gap-2">
						<span className="font-mono text-3xl font-semibold text-fg xl:text-4xl">
							{price === null || price === undefined || price === ""
								? "n/a"
								: currency(price, { currency: currencyCode || "USD" })}
						</span>
						{currencyCode && (
							<span className="text-xs text-muted">{currencyCode}</span>
						)}
					</p>
				</div>
				<p className={`font-mono text-sm ${tone}`}>
					{hasChange ? signed(change, { currency: currencyCode || "USD" }) : "n/a"}
					{hasPercent && (
						<span className="ml-2">({percent(changePercent / 100, { signed: true })})</span>
					)}
				</p>
			</div>
		</Card>
	);
};

export default Overview;
