import emailjs from "@emailjs/browser";
import {
	alpacaKey,
	alpacaSecret,
	backendUrl,
	baseUrls,
	emailjs as emailjsConfig,
	finnhubToken,
	fmpKey,
	sentimentUrl,
} from "../config.js";

const JSON_HEADERS = { "Content-Type": "application/json" };

function isSignalLike(value) {
	return (
		value !== null &&
		typeof value === "object" &&
		typeof value.aborted === "boolean" &&
		typeof value.addEventListener === "function"
	);
}

function toRequestInit(options) {
	if (!options) return {};
	if (isSignalLike(options)) return { signal: options };
	if (typeof options === "object") return { ...options };
	return {};
}

function splitParamsOptions(params, options) {
	if (isSignalLike(params)) return [{}, { signal: params }];
	if (params && typeof params === "object" && "signal" in params) {
		const { signal, ...rest } = params;
		return [rest, { ...(options || {}), signal }];
	}
	return [params || {}, options || {}];
}

function cleanParams(params = {}) {
	const cleaned = {};
	Object.entries(params).forEach(([key, value]) => {
		if (value === null || value === undefined || value === "") return;
		cleaned[key] = String(value);
	});
	return cleaned;
}

function extractErrorMessage(data, status) {
	if (data && typeof data === "object") {
		const candidate = data.message || data.error || data.msg || data.detail;
		if (typeof candidate === "string" && candidate.trim()) {
			return candidate.trim();
		}
		if (candidate) return String(candidate);
	}
	if (typeof data === "string" && data.trim()) return data.trim();
	return `Request failed with status ${status}`;
}

async function parseResponseBody(response) {
	let text = "";
	try {
		text = await response.text();
	} catch {
		return null;
	}
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

export async function request(url, options = {}) {
	const response = await fetch(url, options);
	const data = await parseResponseBody(response);
	if (!response.ok) {
		const error = new Error(
			extractErrorMessage(data, response.status)
		);
		error.status = response.status;
		error.data = data;
		throw error;
	}
	return data;
}

function alpacaHeaders(extra = {}) {
	return {
		accept: "application/json",
		"APCA-API-KEY-ID": alpacaKey,
		"APCA-API-SECRET-KEY": alpacaSecret,
		...extra,
	};
}

export function alpacaRequest(path, init = {}) {
	const { headers = {}, ...rest } = init || {};
	return request(`${baseUrls.alpacaTrading}${path}`, {
		...rest,
		headers: { ...alpacaHeaders(), ...headers },
	});
}

export function getAccount(options) {
	return alpacaRequest("/v2/account", toRequestInit(options));
}

export function getClock(options) {
	return alpacaRequest("/v2/clock", toRequestInit(options));
}

export function getPositions(options) {
	return alpacaRequest("/v2/positions", toRequestInit(options));
}

export function getOrders(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const query = new URLSearchParams(
		cleanParams({ status: "all", limit: 100, ...queryParams })
	);
	return alpacaRequest(
		`/v2/orders?${query.toString()}`,
		toRequestInit(requestOptions)
	);
}

export function submitOrder(body, options) {
	return alpacaRequest("/v2/orders", {
		method: "POST",
		body: JSON.stringify(body ?? {}),
		...toRequestInit(options),
		headers: JSON_HEADERS,
	});
}

export const postOrder = submitOrder;

export function getActivities(options) {
	return alpacaRequest("/v2/account/activities", toRequestInit(options));
}

export function getPortfolioHistory(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const query = new URLSearchParams(
		cleanParams({
			intraday_reporting: "market_hours",
			pnl_reset: "per_day",
			...queryParams,
		})
	);
	return alpacaRequest(
		`/v2/account/portfolio/history?${query.toString()}`,
		toRequestInit(requestOptions)
	);
}

export function getLatestBar(symbol, options) {
	const normalized = String(symbol ?? "").trim().toUpperCase();
	return request(
		`${baseUrls.alpacaData}/v2/stocks/${encodeURIComponent(
			normalized
		)}/bars/latest?feed=iex`,
		{
			...toRequestInit(options),
			headers: alpacaHeaders(),
		}
	);
}

export function authenticate(userData, options) {
	return request(`${backendUrl}/api/authenticate`, {
		method: "POST",
		headers: JSON_HEADERS,
		body: JSON.stringify(userData ?? {}),
		...toRequestInit(options),
	});
}

export function getNews(options) {
	return request(`${backendUrl}/news`, toRequestInit(options));
}

export function fetchModels(options) {
	return request(
		`${backendUrl}/api/fetchModelDetails`,
		toRequestInit(options)
	);
}

export function addModel(payload, options) {
	return request(`${backendUrl}/api/models/add`, {
		method: "POST",
		headers: JSON_HEADERS,
		body: JSON.stringify(payload ?? {}),
		...toRequestInit(options),
	});
}

export function getKeys(email, options) {
	return request(
		`${backendUrl}/api/keys/${encodeURIComponent(String(email ?? ""))}`,
		toRequestInit(options)
	);
}

export function updateKeys(payload, options) {
	return request(`${backendUrl}/api/updateKeys`, {
		method: "PUT",
		headers: JSON_HEADERS,
		body: JSON.stringify(payload ?? {}),
		...toRequestInit(options),
	});
}

export function getBuyers(modelId, options) {
	return request(
		`${backendUrl}/api/models/buyers/${encodeURIComponent(
			String(modelId ?? "")
		)}`,
		toRequestInit(options)
	);
}

export function addBuyer(modelId, payload, options) {
	return request(
		`${backendUrl}/api/models/buyers/add/${encodeURIComponent(
			String(modelId ?? "")
		)}`,
		{
			method: "POST",
			headers: JSON_HEADERS,
			body: JSON.stringify(payload ?? {}),
			...toRequestInit(options),
		}
	);
}

function finnhubRequest(path, params, options) {
	const query = new URLSearchParams(
		cleanParams({ ...params, token: finnhubToken })
	);
	return request(
		`${baseUrls.finnhub}${path}?${query.toString()}`,
		toRequestInit(options)
	);
}

export function finnhubSearch(query, options) {
	return finnhubRequest("/search", { q: query ?? "" }, options);
}

export function finnhubProfile(symbol, options) {
	return finnhubRequest("/stock/profile2", { symbol: symbol ?? "" }, options);
}

export function finnhubQuote(symbol, options) {
	return finnhubRequest("/quote", { symbol: symbol ?? "" }, options);
}

function fmpRequest(path, params, options) {
	const query = new URLSearchParams(
		cleanParams({ ...params, apikey: fmpKey })
	);
	return request(
		`${baseUrls.fmp}${path}?${query.toString()}`,
		toRequestInit(options)
	);
}

export function fmpSentiment(symbol, options) {
	return fmpRequest(
		"/v4/historical/social-sentiment",
		{ symbol: symbol ?? "", page: 0 },
		options
	);
}

export function fmpSearch(query, options) {
	return fmpRequest(
		"/v3/search",
		{ query: query ?? "", limit: 1, exchange: "NYSE" },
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
	const response = await fetch(sentimentUrl, {
		method: "POST",
		headers: { ...JSON_HEADERS, accept: "text/plain, application/json" },
		body: JSON.stringify({ symbol: activeSymbol }),
		...toRequestInit(activeOptions),
	});
	const text = (await response.text()).trim();
	if (!response.ok) {
		throw new Error(text || `Request failed with status ${response.status}`);
	}
	const value = Number.parseFloat(text);
	if (!Number.isFinite(value)) {
		throw new Error("Invalid sentiment response");
	}
	return value;
}

export function sendContactEmail(formElement) {
	return emailjs.sendForm(
		emailjsConfig.serviceId,
		emailjsConfig.templateId,
		formElement,
		emailjsConfig.publicKey
	);
}
