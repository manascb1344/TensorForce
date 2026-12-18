import emailjs from "@emailjs/browser";
import {
	backendUrl,
	baseUrls,
	emailjs as emailjsConfig,
	finnhubToken,
	fmpKey,
	sentimentUrl,
} from "../config.js";
import {
	getAuthToken,
	notifyUnauthorized,
	refreshAuthToken,
} from "./authToken.js";

const JSON_HEADERS = { "Content-Type": "application/json" };
const DEFAULT_HEADERS = { Accept: "application/json" };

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

function normalizeHeaders(headers) {
	if (!headers) return {};
	if (typeof Headers !== "undefined" && headers instanceof Headers) {
		const normalized = {};
		headers.forEach((value, key) => {
			normalized[key] = value;
		});
		return normalized;
	}
	if (Array.isArray(headers)) {
		return Object.fromEntries(headers);
	}
	if (typeof headers === "object") return { ...headers };
	return {};
}

function mergeHeaders(...sources) {
	const merged = {};
	sources.forEach((source) => {
		const headers = normalizeHeaders(source);
		Object.entries(headers).forEach(([key, value]) => {
			if (value === undefined) return;
			const existingKey = Object.keys(merged).find(
				(existing) => existing.toLowerCase() === key.toLowerCase()
			);
			if (existingKey && existingKey !== key) {
				delete merged[existingKey];
			}
			merged[key] = value;
		});
	});
	return merged;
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

function createResponseError(data, status) {
	const error = new Error(extractErrorMessage(data, status));
	error.status = status;
	error.data = data;
	return error;
}

function isAuthChallenge(data) {
	return (
		data !== null &&
		typeof data === "object" &&
		data.error === "Unauthorized"
	);
}

async function parseResponseBody(response) {
	let text = "";
	try {
		text = await response.text();
	} catch (error) {
		if (error?.name === "AbortError") throw error;
		return null;
	}
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

export async function request(url, options = {}, requestOptions = {}) {
	const { auth = false, handle401 = false } = requestOptions || {};
	const { headers: callerHeaders, ...rest } = toRequestInit(options);

	let token = null;
	if (auth) {
		token = await getAuthToken();
	}

	const buildInit = (activeToken) => ({
		...rest,
		headers: mergeHeaders(
			DEFAULT_HEADERS,
			callerHeaders,
			activeToken ? { Authorization: `Bearer ${activeToken}` } : {}
		),
	});

	const response = await fetch(url, buildInit(token));
	const data = await parseResponseBody(response);
	if (response.ok) {
		return data;
	}

	if (
		!(
			auth &&
			handle401 &&
			token &&
			response.status === 401 &&
			isAuthChallenge(data)
		)
	) {
		throw createResponseError(data, response.status);
	}

	let refreshedToken = null;
	try {
		refreshedToken = await refreshAuthToken();
	} catch {
		refreshedToken = null;
	}

	if (!refreshedToken) {
		notifyUnauthorized();
		throw createResponseError(data, response.status);
	}

	const retryResponse = await fetch(url, buildInit(refreshedToken));
	const retryData = await parseResponseBody(retryResponse);
	if (retryResponse.ok) {
		return retryData;
	}
	if (retryResponse.status === 401) {
		notifyUnauthorized();
	}
	throw createResponseError(retryData, retryResponse.status);
}

export function backendRequest(path, init = {}, opts = {}) {
	return request(`${backendUrl}${path}`, init, {
		auth: true,
		handle401: true,
		...opts,
	});
}

function jsonRequestInit(method, payload, options) {
	const {
		headers: callerHeaders,
		body: callerBody,
		...rest
	} = toRequestInit(options);
	return {
		method,
		...rest,
		headers: mergeHeaders(JSON_HEADERS, callerHeaders),
		body:
			callerBody !== undefined
				? callerBody
				: JSON.stringify(payload ?? {}),
	};
}

export function getAccount(options) {
	return backendRequest(
		"/api/alpaca/account",
		toRequestInit(options)
	);
}

export function getClock(options) {
	return backendRequest("/api/alpaca/clock", toRequestInit(options));
}

export function getPositions(options) {
	return backendRequest(
		"/api/alpaca/positions",
		toRequestInit(options)
	);
}

export function getOrders(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const query = new URLSearchParams(
		cleanParams({ status: "all", limit: 100, ...queryParams })
	);
	return backendRequest(
		`/api/alpaca/orders?${query.toString()}`,
		toRequestInit(requestOptions)
	);
}

export function submitOrder(body, options) {
	return backendRequest(
		"/api/alpaca/orders",
		jsonRequestInit("POST", body, options)
	);
}

export const postOrder = submitOrder;

export function getActivities(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const {
		activity_types: activityTypesSnake,
		activityTypes,
		date,
		after,
		until,
		direction,
		page_size: pageSizeSnake,
		pageSize,
		page_token: pageTokenSnake,
		pageToken,
	} = queryParams;
	const query = new URLSearchParams(
		cleanParams({
			activity_types: activityTypesSnake ?? activityTypes,
			date,
			after,
			until,
			direction,
			page_size: pageSizeSnake ?? pageSize,
			page_token: pageTokenSnake ?? pageToken,
		})
	);
	const queryString = query.toString();
	return backendRequest(
		`/api/alpaca/account/activities${queryString ? `?${queryString}` : ""}`,
		toRequestInit(requestOptions)
	);
}

export function getPortfolioHistory(params = {}, options) {
	const [queryParams, requestOptions] = splitParamsOptions(
		params,
		options
	);
	const {
		period,
		timeframe,
		date_start: dateStart,
		date_end: dateEnd,
		extended_hours: extendedHours,
	} = queryParams;
	const query = new URLSearchParams(
		cleanParams({
			period,
			timeframe,
			date_start: dateStart,
			date_end: dateEnd,
			extended_hours: extendedHours,
		})
	);
	const queryString = query.toString();
	return backendRequest(
		`/api/alpaca/account/portfolio/history${queryString ? `?${queryString}` : ""}`,
		toRequestInit(requestOptions)
	);
}

export function getLatestBar(symbol, options) {
	const normalized = String(symbol ?? "").trim().toUpperCase();
	return backendRequest(
		`/api/alpaca/bars/${encodeURIComponent(normalized)}`,
		toRequestInit(options)
	);
}

export function authenticate(userData, options) {
	return backendRequest(
		"/api/authenticate",
		jsonRequestInit("POST", userData, options)
	);
}

export function getNews(options) {
	return backendRequest("/news", toRequestInit(options));
}

export function fetchModels(options) {
	return backendRequest("/api/fetchModelDetails", toRequestInit(options));
}

export function addModel(payload, options) {
	return backendRequest(
		"/api/models/add",
		jsonRequestInit("POST", payload, options)
	);
}

export function getKeys(email, options) {
	return backendRequest(
		`/api/keys/${encodeURIComponent(String(email ?? ""))}`,
		toRequestInit(options)
	);
}

export function updateKeys(payload, options) {
	return backendRequest(
		"/api/updateKeys",
		jsonRequestInit("PUT", payload, options)
	);
}

export function getBuyers(modelId, options) {
	return backendRequest(
		`/api/models/buyers/${encodeURIComponent(String(modelId ?? ""))}`,
		toRequestInit(options)
	);
}

export function addBuyer(modelId, payload = {}, options) {
	return backendRequest(
		`/api/models/buyers/add/${encodeURIComponent(String(modelId ?? ""))}`,
		jsonRequestInit("POST", payload, options)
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
	const { headers: callerHeaders, ...rest } = toRequestInit(activeOptions);
	const response = await fetch(sentimentUrl, {
		method: "POST",
		...rest,
		headers: mergeHeaders(
			{ ...JSON_HEADERS, accept: "text/plain, application/json" },
			callerHeaders
		),
		body:
			rest.body !== undefined
				? rest.body
				: JSON.stringify({ symbol: activeSymbol }),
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
