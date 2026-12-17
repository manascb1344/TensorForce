import {
	finnhubProfile,
	finnhubQuote,
	finnhubSearch,
} from "../../../../lib/api.js";

/** Thin wrapper around finnhubSearch: returns the Finnhub search response (`result` array). */
export const searchSymbol = (query, signal) => finnhubSearch(query, signal);

/** Thin wrapper around finnhubProfile: returns the company profile response. */
export const fetchStockDetails = (stockSymbol, signal) =>
	finnhubProfile(stockSymbol, signal);

/** Thin wrapper around finnhubQuote: quote `c` is the current price. */
export const fetchQuote = (stockSymbol, signal) =>
	finnhubQuote(stockSymbol, signal);
