import React from "react";
import Card from "./Card";
import { date as formatDate, number as formatNumber } from "../../../lib/format";

const ROWS = [
	{ key: "name", label: "Name" },
	{ key: "country", label: "Country" },
	{ key: "currency", label: "Currency" },
	{ key: "exchange", label: "Exchange" },
	{ key: "ipo", label: "IPO Date", format: formatDate },
	{ key: "marketCapitalization", label: "Market Cap", format: (value) => `${formatNumber(Number(value) / 1000, { digits: 2 })}B` },
	{ key: "finnhubIndustry", label: "Industry" },
];

const Details = ({ details = {} }) => (
	<Card>
		<dl className="flex flex-col divide-y divide-line">
			{ROWS.map(({ key, label, format }) => {
				const value = details[key];
				const display =
					value === null || value === undefined || value === ""
						? "n/a"
						: format
						? format(value)
						: value;
				return (
					<div
						key={key}
						className="flex items-baseline justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0"
					>
						<dt className="shrink-0 text-secondary">{label}</dt>
						<dd className="min-w-0 break-words text-right font-mono font-medium text-fg">
							{display}
						</dd>
					</div>
				);
			})}
		</dl>
	</Card>
);

export default Details;
