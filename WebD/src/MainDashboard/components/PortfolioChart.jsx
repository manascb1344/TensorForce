import React from "react";
import { useApi } from "../../hooks/useApi";
import * as api from "../../lib/api";
import { date as formatDate } from "../../lib/format";
import { LineChart, StateMessage } from "../../components/ui";

const PortfolioChart = () => {
	const historyApi = useApi(
		(signal) => api.getPortfolioHistory({ period: "1M", timeframe: "1D" }, signal),
		[]
	);

	const history = historyApi.data;
	const timestamps = Array.isArray(history?.timestamp) ? history.timestamp : [];
	const equity = Array.isArray(history?.equity) ? history.equity : [];

	const data = timestamps
		.map((timestamp, i) => ({
			label: formatDate(Number(timestamp) * 1000),
			value: Number(equity[i]),
		}))
		.filter(
			(point) =>
				point.label !== "n/a" && Number.isFinite(point.value)
		);

	return (
		<div className="flex min-w-0 flex-col gap-3">
			<h2 className="text-lg font-semibold text-fg">Portfolio</h2>
			{historyApi.loading ? (
				<StateMessage state="loading" title="Loading portfolio history" />
			) : historyApi.error ? (
				<StateMessage
					state="error"
					title="Could not load portfolio history"
					message={historyApi.error.message}
					onRetry={historyApi.retry}
				/>
			) : data.length === 0 ? (
				<StateMessage
					state="empty"
					title="No portfolio data"
					message="Equity history will appear once it is available."
				/>
			) : (
				<LineChart
					data={data}
					valueLabel="Equity"
					xLabel="Date"
					className="min-w-0"
				/>
			)}
		</div>
	);
};

export default PortfolioChart;
