import { backendUrl } from "../../config.js";
import {
	getAuthToken,
	notifyUnauthorized,
	refreshAuthToken,
} from "../authToken.js";
import {
	ApiError,
	createResponseError,
	isAuthChallenge,
	isSuccessFalse,
} from "./errors.js";
import {
	DEFAULT_HEADERS,
	mergeHeaders,
	normalizeTimeoutMs,
	toRequestInit,
} from "./requestOptions.js";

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

function hasRefreshableAuth(auth, handle401, token) {
	return Boolean(auth && handle401 && token);
}

function shouldRefreshUnauthorized({
	auth,
	handle401,
	token,
	response,
	data,
}) {
	return (
		hasRefreshableAuth(auth, handle401, token) &&
		response?.status === 401 &&
		isAuthChallenge(data)
	);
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
		!shouldRefreshUnauthorized({
			auth,
			handle401,
			token,
			response: first.response,
			data: first.data,
		})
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
