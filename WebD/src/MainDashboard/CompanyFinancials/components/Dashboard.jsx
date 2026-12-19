import React, { useContext } from "react";
import { PageHeader, StateMessage } from "../../../components/ui";
import { useApi } from "../../../hooks/useApi";
import { fetchQuote, fetchStockDetails } from "../utils/api/stock-api";
import Overview from "./Overview";
import Details from "./Details";
import Chart from "./Chart";
import Header from "./Header";
import StockContext from "../context/StockContext";

const Dashboard = () => {
	const { stockSymbol } = useContext(StockContext);

	const {
		data: stockDetails,
		loading: detailsLoading,
		error: detailsError,
		retry: retryDetails,
	} = useApi((signal) => fetchStockDetails(stockSymbol, signal), [stockSymbol]);

	const {
		data: quote,
		loading: quoteLoading,
		error: quoteError,
		retry: retryQuote,
	} = useApi((signal) => fetchQuote(stockSymbol, signal), [stockSymbol]);

	const profile = stockDetails || {};
	const price = quote ? quote.c : undefined;
	const name = profile.name;

	const retryAll = () => {
		retryDetails();
		retryQuote();
	};

	return (
		<div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 p-4 md:gap-6 md:p-6">
			<PageHeader
				title={stockSymbol}
				description={
					name
						? `${name} quote, profile and chart. Place paper orders from the ticket.`
						: "Live quote, company profile and chart. Place paper orders from the ticket."
				}
			/>

			<Header name={name} />

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
				<div className="min-w-0">
					<Chart />
				</div>
				<div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 lg:flex lg:flex-col">
					{quoteError ? (
						<StateMessage
							state="error"
							title="Quote unavailable"
							message={quoteError.message}
							onRetry={retryAll}
						/>
					) : quoteLoading ? (
						<StateMessage state="loading" title="Loading quote" />
					) : (
						<Overview
							symbol={stockSymbol}
							price={price}
							change={quote?.d}
							changePercent={quote?.dp}
							currency={profile.currency}
						/>
					)}
					{detailsError ? (
						<StateMessage
							state="error"
							title="Company profile unavailable"
							message={detailsError.message}
							onRetry={retryAll}
						/>
					) : detailsLoading ? (
						<StateMessage
							state="loading"
							title="Loading company details"
						/>
					) : (
						<Details details={profile} />
					)}
				</div>
			</div>
		</div>
	);
};

export default Dashboard;
