import emailjs from "@emailjs/browser";
import { backendUrl, emailjs as emailjsConfig } from "../config.js";
import {
	getAuthToken,
	notifyUnauthorized,
	refreshAuthToken,
} from "./authToken.js";

const JSON_HEADERS = { "Content-Type": "application/json" };
const DEFAULT_HEADERS = { Accept: "application/json" };

const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

const isHtmlText = (value) =>
	/^\s*<!doctype\s+html/i.test(value) ||
	/^\s*<[a-z!/]/i.test(value) ||
	/<(?:html|head|body|div|script|title|p)\b/i.test(value);

export class ApiError extends Error {
	constructor(options = {}) {
		const {
			message = "",
			status = null,
			data = null,
			code = null,
			kind = "http",
			details = null,
			requestId = null,
			retryAfterMs = null,
			retryable = false,
			authExpired = false,
			cause,
		} = typeof options === "string" ? { message: options } : options || {};
		const numericStatus = typeof status === "number" ? status : null;
		const fallback =
			numericStatus !== null
				? `Request failed with status ${numericStatus}`
				: "Request failed.";
		const finalMessage =
			typeof message === "string" && message.trim()
				? message.trim()
				: fallback;
		super(finalMessage);
		this.name = "ApiError";
		this.status = numericStatus;
		this.data = data === undefined ? null : data;
		this.code = code === null || code === undefined ? null : String(code);
		this.kind = kind;
		this.details = details === undefined ? null : details;
		this.requestId = requestId === undefined ? null : requestId;
		this.retryAfterMs = Number.isFinite(retryAfterMs)
			? retryAfterMs
			: null;
		this.retryable = Boolean(retryable);
		this.authExpired = Boolean(authExpired);
		if (cause !== undefined) this.cause = cause;
	}
}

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

function getResponseHeader(response, name) {
	const headers = response?.headers;
	if (!headers) return null;
	const lower = name.toLowerCase();
	try {
		if (typeof headers.get === "function") {
			const direct = headers.get(name);
			if (direct !== null && direct !== undefined) return direct;
			const lowered = headers.get(lower);
			if (lowered !== null && lowered !== undefined) return lowered;
			return null;
		}
	} catch {
		return null;
	}
	if (typeof headers === "object") {
		const key = Object.keys(headers).find(
			(candidate) => candidate.toLowerCase() === lower
		);
		if (key && headers[key] !== undefined && headers[key] !== null) {
			return headers[key];
		}
	}
	return null;
}

function parseRetryAfterMs(response) {
	const raw = getResponseHeader(response, "Retry-After");
	if (raw === null || raw === undefined) return null;
	const value = String(raw).trim();
	if (!value) return null;
	if (/^\d+(?:\.\d+)?$/.test(value)) {
		return Math.round(Number(value) * 1000);
	}
	const timestamp = Date.parse(value);
	if (Number.isFinite(timestamp)) {
		return Math.max(0, timestamp - Date.now());
	}
	return null;
}

function extractMessageCandidate(data, depth = 0) {
	if (depth > 4 || data === null || data === undefined) return null;
	if (typeof data === "string") {
		const trimmed = data.trim();
		if (!trimmed || isHtmlText(trimmed)) return null;
		return trimmed.length > 500 ? `${trimmed.slice(0, 500)}...` : trimmed;
	}
	if (Array.isArray(data)) {
		for (const item of data) {
			const message = extractMessageCandidate(item, depth + 1);
			if (message) return message;
		}
		return null;
	}
	if (typeof data !== "object") return null;
	const keys = [
		"message",
		"error",
		"msg",
		"detail",
		"details",
		"Error Message",
		"errorMessage",
		"error_message",
		"error_description",
	];
	const lowerKeys = new Map(
		Object.keys(data).map((key) => [key.toLowerCase(), key])
	);
	const orderedKeys = [
		...keys,
		...Array.from(lowerKeys.values()).filter(
			(key) => !keys.includes(key)
		),
	];
	const seen = new Set();
	for (const key of orderedKeys) {
		const actual = Object.prototype.hasOwnProperty.call(data, key)
			? key
			: lowerKeys.get(key.toLowerCase());
		if (!actual || seen.has(actual)) continue;
		seen.add(actual);
		const value = data[actual];
		if (
			value === null ||
			value === undefined ||
			typeof value === "boolean"
		) {
			continue;
		}
		const message = extractMessageCandidate(value, depth + 1);
		if (message) return message;
	}
	return null;
}

function extractErrorMessage(data, status) {
	const candidate = extractMessageCandidate(data);
	if (candidate) return candidate;
	return status !== null && status !== undefined
		? `Request failed with status ${status}`
		: "Request failed.";
}

function extractCode(data, depth = 0) {
	if (depth > 3 || !data || typeof data !== "object") return null;
	if (Array.isArray(data)) {
		for (const item of data) {
			const code = extractCode(item, depth + 1);
			if (code !== null) return code;
		}
		return null;
	}
	for (const key of ["code", "errorCode", "error_code"]) {
		const value = data[key];
		if (typeof value === "string" && value.trim()) return value.trim();
		if (typeof value === "number" && Number.isFinite(value)) {
			return String(value);
		}
	}
	if (data.error && typeof data.error === "object") {
		return extractCode(data.error, depth + 1);
	}
	return null;
}

function extractDetails(data, depth = 0) {
	if (depth > 3 || !data || typeof data !== "object") return null;
	if (Array.isArray(data)) {
		for (const item of data) {
			const details = extractDetails(item, depth + 1);
			if (details !== null) return details;
		}
		return null;
	}
	if (data.details !== undefined && data.details !== null) {
		return data.details;
	}
	if (data.error && typeof data.error === "object") {
		const details = extractDetails(data.error, depth + 1);
		if (details !== null) return details;
	}
	return null;
}

const isRetryableStatus = (status) =>
	typeof status === "number" && RETRYABLE_STATUSES.has(status);

function createResponseError(response, data, overrides = {}) {
	const status =
		typeof response?.status === "number" ? response.status : null;
	const code = extractCode(data) ?? overrides.code ?? null;
	return new ApiError({
		status,
		data,
		message: extractErrorMessage(data, status),
		code,
		kind: overrides.kind || "http",
		details: extractDetails(data),
		requestId: getResponseHeader(response, "X-Request-Id"),
		retryAfterMs: parseRetryAfterMs(response),
		retryable:
			overrides.retryable !== undefined
				? overrides.retryable
				: isRetryableStatus(status),
		authExpired: Boolean(overrides.authExpired),
		cause: overrides.cause,
	});
}

function isSuccessFalse(data) {
	return (
		data !== null &&
		typeof data === "object" &&
		!Array.isArray(data) &&
		data.success === false
	);
}

function isAuthChallenge(data) {
	return (
		data !== null &&
		typeof data === "object" &&
		data.error === "Unauthorized"
	);
}

function createTransportError(error, kind) {
	if (kind === "timeout") {
		return new ApiError({
			status: null,
			data: null,
			code: "TIMEOUT",
			kind: "timeout",
			message: "Request timed out. Try again.",
			retryable: true,
			authExpired: false,
			cause: error,
		});
	}
	return new ApiError({
		status: null,
		data: null,
		code: "NETWORK_ERROR",
		kind: "network",
		message:
			"Network request failed. Check your connection and try again.",
		retryable: true,
		authExpired: false,
		cause: error,
	});
}

function normalizeTimeoutMs(...candidates) {
	for (const candidate of candidates) {
		const value = Number(candidate);
		if (Number.isFinite(value) && value > 0) return value;
	}
	return null;
}

async function performFetch(url, init, { timeoutMs, callerSignal } = {}) {
	if (!timeoutMs) {
		try {
			return await fetch(url, init);
		} catch (error) {
			if (error?.name === "AbortError" || error?.name === "TimeoutError") {
				if (error?.name === "TimeoutError") {
					throw createTransportError(error, "timeout");
				}
				throw error;
			}
			throw createTransportError(error, "network");
		}
	}

	const controller = new AbortController();
	let timedOut = false;
	const onCallerAbort = () => {
		controller.abort(callerSignal?.reason);
	};
	if (callerSignal?.aborted) {
		controller.abort(callerSignal.reason);
	} else if (callerSignal) {
		callerSignal.addEventListener("abort", onCallerAbort, { once: true });
	}
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, timeoutMs);

	try {
		return await fetch(url, { ...init, signal: controller.signal });
	} catch (error) {
		if (timedOut) throw createTransportError(error, "timeout");
		if (
			error?.name === "AbortError" ||
			error?.name === "TimeoutError" ||
			callerSignal?.aborted
		) {
			if (error?.name === "TimeoutError") {
				throw createTransportError(error, "timeout");
			}
			throw error;
		}
		throw createTransportError(error, "network");
	} finally {
		clearTimeout(timer);
		if (callerSignal) {
			callerSignal.removeEventListener("abort", onCallerAbort);
		}
	}
}

async function parseResponseBody(response) {
	if (response?.status === 204 || response?.status === 205) return null;
	const raw = await response.text();
	const text =
		typeof raw === "string" ? raw : raw == null ? "" : String(raw);
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}

export async function request(url, options = {}, requestOptions = {}) {
	const { auth = false, handle401 = false, timeoutMs = null } =
		requestOptions || {};
	const {
		headers: callerHeaders,
		signal: callerSignal,
		timeoutMs: initTimeoutMs,
		...rest
	} = toRequestInit(options);
	const effectiveTimeoutMs = normalizeTimeoutMs(timeoutMs, initTimeoutMs);

	let token = null;
	if (auth) {
		token = await getAuthToken();
	}

	const buildInit = (activeToken) => ({
		...rest,
		...(callerSignal ? { signal: callerSignal } : {}),
		headers: mergeHeaders(
			DEFAULT_HEADERS,
			callerHeaders,
			activeToken ? { Authorization: `Bearer ${activeToken}` } : {}
		),
	});

	const perform = async (activeToken) => {
		const response = await performFetch(url, buildInit(activeToken), {
			timeoutMs: effectiveTimeoutMs,
			callerSignal,
		});
		const data = await parseResponseBody(response);
		return { response, data };
	};

	const first = await perform(token);
	if (first.response.ok) {
		if (isSuccessFalse(first.data)) {
			throw createResponseError(first.response, first.data, {
				code: "SUCCESS_FALSE",
			});
		}
		return first.data;
	}

	if (
		!(
			auth &&
			handle401 &&
			token &&
			first.response.status === 401 &&
			isAuthChallenge(first.data)
		)
	) {
		throw createResponseError(first.response, first.data);
	}

	let refreshedToken = null;
	try {
		refreshedToken = await refreshAuthToken();
	} catch {
		refreshedToken = null;
	}

	if (!refreshedToken) {
		notifyUnauthorized();
		throw createResponseError(first.response, first.data, {
			authExpired: true,
		});
	}

	const retry = await perform(refreshedToken);
	if (retry.response.ok) {
		if (isSuccessFalse(retry.data)) {
			throw createResponseError(retry.response, retry.data, {
				code: "SUCCESS_FALSE",
			});
		}
		return retry.data;
	}
	if (retry.response.status === 401) {
		notifyUnauthorized();
	}
	throw createResponseError(retry.response, retry.data, {
		authExpired: retry.response.status === 401,
	});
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

export function fmpSentiment(symbol, options) {
	return marketRequest(
		"/api/market/fmp/social-sentiment",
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
	const score = Number(data?.score);
	if (!Number.isFinite(score)) {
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

export function sendContactEmail(formElement) {
	return emailjs.sendForm(
		emailjsConfig.serviceId,
		emailjsConfig.templateId,
		formElement,
		emailjsConfig.publicKey
	);
}
