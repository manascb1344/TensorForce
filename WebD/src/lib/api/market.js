import { backendRequest } from "./client.js";
import { ApiError } from "./errors.js";
import {
	cleanParams,
	isSignalLike,
	jsonRequestInit,
	toRequestInit,
} from "./requestOptions.js";

function marketRequest(path, params, options) {
	const query = new URLSearchParams(cleanParams(params));
	const queryString = query.toString();
	return backendRequest(
		`${path}${queryString ? `?${queryString}` : ""}`,
		toRequestInit(options)
	);
}

export function finnhubSearch(query, options) {
	return marketRequest(
		"/api/market/finnhub/search",
		{ q: query ?? "" },
		options
	);
}

export function finnhubProfile(symbol, options) {
	return marketRequest(
		"/api/market/finnhub/profile",
		{ symbol: symbol ?? "" },
		options
	);
}

export function finnhubQuote(symbol, options) {
	return marketRequest(
		"/api/market/finnhub/quote",
		{ symbol: symbol ?? "" },
		options
	);
}

export function fmpSearch(query, options) {
	return marketRequest(
		"/api/market/fmp/search",
		{ query: query ?? "" },
		options
	);
}

export async function getSentiment(symbol = "SPY", options) {
	let activeSymbol = symbol;
	let activeOptions = options;
	if (isSignalLike(symbol)) {
		activeSymbol = "SPY";
		activeOptions = symbol;
	}
	const data = await backendRequest(
		"/api/market/sentiment",
		jsonRequestInit("POST", { symbol: activeSymbol }, activeOptions)
	);
	if (data && typeof data === "object" && data.score === null) {
		return null;
	}
	const score = Number(data?.score);
	if (!Number.isFinite(score) || data?.score === undefined || data?.score === "") {
		throw new ApiError({
			status: null,
			data: data ?? null,
			code: "INVALID_SENTIMENT",
			kind: "malformed",
			message: "Invalid sentiment response",
			retryable: false,
			authExpired: false,
		});
	}
	return score;
}
