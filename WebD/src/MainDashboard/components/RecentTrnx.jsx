import React from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import * as api from "../../lib/api";
import { mapActivity } from "../../lib/mappers";
import { currency } from "../../lib/format";
import { Card, StateMessage } from "../../components/ui";

const RecentTrnx = () => {
	const activitiesApi = useApi(api.getActivities, []);

	const rows = (mapActivity(activitiesApi.data) || []).slice(0, 5);

	return (
		<Card className="min-w-0 p-4">
			<div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
				<h2 className="text-lg font-semibold text-fg">Recent transactions</h2>
				<Link
					to="/dashboardv2/orders"
					className="rounded text-sm text-accent underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
				>
					All orders
				</Link>
			</div>

			{activitiesApi.loading ? (
				<StateMessage
					state="loading"
					title="Loading transactions"
					className="mt-4"
				/>
			) : activitiesApi.error ? (
				<StateMessage
					state="error"
					title="Could not load transactions"
					message={activitiesApi.error.message}
					onRetry={activitiesApi.retry}
					className="mt-4"
				/>
			) : rows.length === 0 ? (
				<StateMessage
					state="empty"
					title="No recent transactions"
					message="Filled orders will show up here."
					className="mt-4"
				/>
			) : (
				<ul className="mt-3 divide-y divide-line">
					{rows.map((row) => (
						<li
							key={row.id}
							className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3"
						>
							<span className="num font-semibold text-fg">
								{row.symbol || "n/a"}
							</span>
							<span
								className={`text-sm font-medium capitalize ${
									row.side === "buy" ? "text-positive" : "text-negative"
								}`}
							>
								{row.side || "n/a"}
							</span>
							<span className="num text-sm text-secondary">
								{row.qty} at {currency(row.price)}
							</span>
						</li>
					))}
				</ul>
			)}
		</Card>
	);
};

export default RecentTrnx;
