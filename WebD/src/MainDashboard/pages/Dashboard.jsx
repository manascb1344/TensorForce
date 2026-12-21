import React, { useState } from "react";
import { useAuth0 } from "../../auth/AuthProvider";
import { useApi } from "../../hooks/useApi";
import * as api from "../../lib/api";
import { currency, signed } from "../../lib/format";
import { normalizeSentiment } from "../../lib/mappers";
import {
	DEFAULT_SENTIMENT_SYMBOLS,
	loadSentimentPreferences,
	saveSentimentPreferences,
} from "../../lib/sentiment";
import {
	Card,
	PageHeader,
	StateMessage,
	StatusBadge,
} from "../../components/ui";
import QuickTrade from "../components/QuickTrade";
import RecentTrnx from "../components/RecentTrnx";
import MarketSentiment from "../components/MarketSentiment";
import PortfolioChart from "../components/PortfolioChart";

const StatCard = ({ label, value, sub, tone }) => (
	<Card className="flex min-w-[140px] flex-col gap-1 p-4">
		<p className="text-sm text-secondary">{label}</p>
		<p className={`num text-2xl font-medium ${tone ? tone : "text-fg"}`}>
			{value}
		</p>
		{sub !== undefined && sub !== null && (
			<p className={`num text-sm ${tone ? tone : "text-muted"}`}>{sub}</p>
		)}
	</Card>
);

const AccountStats = ({ account }) => {
	const equity = Number(account?.equity);
	const lastEquity = Number(account?.last_equity);
	const hasChange =
		Number.isFinite(equity) &&
		Number.isFinite(lastEquity) &&
		lastEquity !== 0;
	const change = hasChange ? equity - lastEquity : null;
	const changePct = hasChange ? change / lastEquity : null;
	const tone =
		change === null || change === 0
			? undefined
			: change > 0
				? "text-positive"
				: "text-negative";

	return (
		<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
			<StatCard
				label="Account number"
				value={account?.account_number ?? "n/a"}
			/>
			<StatCard
				label="Buying power"
				value={currency(account?.buying_power)}
			/>
			<StatCard label="Cash" value={currency(account?.cash)} />
			<StatCard
				label="Daily change"
				value={
					change === null
						? "n/a"
						: signed(change, { currency: "USD", digits: 2 })
				}
				sub={changePct === null ? null : `${signed(changePct * 100, { digits: 2 })}%`}
				tone={tone}
			/>
		</div>
	);
};

const Dashboard = () => {
	const { user } = useAuth0();
	const [preferences, setPreferences] = useState(loadSentimentPreferences);
	const dashboardSymbol = preferences.dashboardSymbol;
	const dashboardSymbols = Array.from(
		new Set(["SPY", ...DEFAULT_SENTIMENT_SYMBOLS])
	);
	const dashboardApi = useApi(
		(signal) =>
			api.getDashboard(
				{ username: user?.name, symbol: dashboardSymbol },
				signal
			),
		[user?.name, dashboardSymbol]
	);
	const updateDashboardSymbol = (value) => {
		setPreferences((previous) => {
			const next = { ...previous, dashboardSymbol: value };
			saveSentimentPreferences(next);
			return next;
		});
	};

	const payload = dashboardApi.data || {};
	const errors = payload.errors || {};
	const fatalError = dashboardApi.error;
	const loading = dashboardApi.loading;
	const retry = dashboardApi.retry;

	const account = payload.account;
	const clock = payload.clock;
	const history = payload.portfolioHistory;
	const activities = payload.activities;
	const sentiment = normalizeSentiment(payload.sentiment);

	const accountError = fatalError || (errors.account ? new Error(errors.account) : null);
	const clockError = fatalError || (errors.clock ? new Error(errors.clock) : null);
	const historyError =
		fatalError || (errors.portfolioHistory ? new Error(errors.portfolioHistory) : null);
	const activitiesError =
		fatalError || (errors.activities ? new Error(errors.activities) : null);
	const sentimentError =
		fatalError || (errors.sentiment ? new Error(errors.sentiment) : null);

	return (
		<div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-10">
			<PageHeader
				title="Dashboard"
				description="Portfolio overview, market status and quick paper trading."
				actions={
					loading ? (
						<span
							aria-hidden="true"
							className="inline-block h-4 w-24 animate-pulse rounded bg-raised"
						/>
					) : clockError ? (
						<span role="alert" className="text-sm text-negative">
							Market status unavailable
							{clockError.message
								? `: ${clockError.message}`
								: ""}
						</span>
					) : typeof clock?.is_open === "boolean" ? (
						<StatusBadge
							status={clock.is_open ? "open" : "closed"}
						/>
					) : (
						<span className="text-sm text-muted">
							Market status unavailable
						</span>
					)
				}
			/>

			{accountError ? (
				<StateMessage
					state="error"
					title="Could not load account"
					message={accountError.message}
					onRetry={retry}
				/>
			) : loading ? (
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
					{[0, 1, 2, 3].map((i) => (
						<div
							key={i}
							aria-hidden="true"
							className="h-[92px] animate-pulse rounded-lg border border-line bg-card"
						/>
					))}
				</div>
			) : (
				<AccountStats account={account} />
			)}

			<div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-3">
				<Card className="xl:col-span-2 p-4">
					<PortfolioChart
						data={history}
						loading={loading}
						error={historyError}
						onRetry={retry}
					/>
				</Card>
				<div className="min-w-0">
					<QuickTrade />
				</div>
			</div>

			<div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-3">
				<div className="min-w-0 lg:col-span-2">
					<RecentTrnx
						data={activities}
						loading={loading}
						error={activitiesError}
						onRetry={retry}
					/>
				</div>
				<Card className="min-w-0 p-4">
					<div className="mb-3 flex items-center justify-between gap-2">
						<label
							htmlFor="dashboard-sentiment-symbol"
							className="text-xs text-muted"
						>
							Sentiment symbol
						</label>
						<select
							id="dashboard-sentiment-symbol"
							value={dashboardSymbol}
							onChange={(event) =>
								updateDashboardSymbol(event.target.value)
							}
							className="h-8 rounded-md border border-line bg-deep px-2 text-sm text-fg"
						>
							{dashboardSymbols.map((symbol) => (
								<option key={symbol} value={symbol}>
									{symbol}
								</option>
							))}
						</select>
					</div>
					{sentimentError ? (
						<StateMessage
							state="error"
							title="Sentiment unavailable"
							message={
								sentimentError.message ||
								"Could not load market sentiment."
							}
							onRetry={retry}
						/>
					) : loading ? (
						<StateMessage state="loading" title="Loading sentiment" />
					) : sentiment === null ? (
						<StateMessage
							state="empty"
							title="Sentiment unavailable"
							message="No sentiment data was returned for this symbol."
						/>
					) : (
						<MarketSentiment
							score={sentiment}
							thresholds={preferences.thresholds}
							meta={payload.sentimentMeta}
						/>
					)}
				</Card>
			</div>
		</div>
	);
};

export default Dashboard;
