const JSON_HEADERS = { "Content-Type": "application/json" };
const DEFAULT_HEADERS = { Accept: "application/json" };

export function isSignalLike(value) {
	return (
		value !== null &&
		typeof value === "object" &&
		typeof value.aborted === "boolean" &&
		typeof value.addEventListener === "function"
	);
}

export function toRequestInit(options) {
	if (!options) return {};
	if (isSignalLike(options)) return { signal: options };
	if (typeof options === "object") return { ...options };
	return {};
}

export function splitParamsOptions(params, options) {
	if (isSignalLike(params)) return [{}, { signal: params }];
	if (params && typeof params === "object" && "signal" in params) {
		const { signal, ...rest } = params;
		return [rest, { ...(options || {}), signal }];
	}
	return [params || {}, options || {}];
}

export function cleanParams(params = {}) {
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

export function mergeHeaders(...sources) {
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

export function normalizeTimeoutMs(...candidates) {
	for (const candidate of candidates) {
		const value = Number(candidate);
		if (Number.isFinite(value) && value > 0) return value;
	}
	return null;
}

export function jsonRequestInit(method, payload, options) {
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

export { DEFAULT_HEADERS, JSON_HEADERS };
