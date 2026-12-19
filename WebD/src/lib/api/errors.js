const RETRYABLE_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

const MESSAGE_KEYS = [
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
	const lowerKeys = new Map(
		Object.keys(data).map((key) => [key.toLowerCase(), key])
	);
	for (const key of MESSAGE_KEYS) {
		const actual = lowerKeys.get(key.toLowerCase());
		if (!actual) continue;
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

export function createResponseError(response, data, overrides = {}) {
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

export function isSuccessFalse(data) {
	return (
		data !== null &&
		typeof data === "object" &&
		!Array.isArray(data) &&
		data.success === false
	);
}

export function isAuthChallenge(data) {
	return (
		data !== null &&
		typeof data === "object" &&
		data.error === "Unauthorized"
	);
}
