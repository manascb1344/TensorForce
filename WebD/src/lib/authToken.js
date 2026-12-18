let handlers = null;
let pendingRefresh = null;
let unauthorizedNotified = false;

export function setAuthTokenHandlers(nextHandlers) {
	handlers = nextHandlers || null;
	pendingRefresh = null;
	unauthorizedNotified = false;
}

export function resetAuthTokenHandlers() {
	handlers = null;
	pendingRefresh = null;
	unauthorizedNotified = false;
}

export async function getAuthToken() {
	if (
		!handlers ||
		typeof handlers.getAccessTokenSilently !== "function"
	) {
		return null;
	}
	try {
		const token = await handlers.getAccessTokenSilently();
		return typeof token === "string" && token.trim() ? token : null;
	} catch {
		return null;
	}
}

export function refreshAuthToken() {
	if (
		!handlers ||
		typeof handlers.getAccessTokenSilently !== "function"
	) {
		return Promise.resolve(null);
	}
	if (!pendingRefresh) {
		const getAccessTokenSilently = handlers.getAccessTokenSilently;
		let result;
		try {
			result = Promise.resolve(
				getAccessTokenSilently({ cacheMode: "off" })
			);
		} catch (error) {
			result = Promise.reject(error);
		}
		const refreshPromise = result
			.then((token) =>
				typeof token === "string" && token.trim() ? token : null
			)
			.finally(() => {
				if (pendingRefresh === refreshPromise) {
					pendingRefresh = null;
				}
			});
		pendingRefresh = refreshPromise;
	}
	return pendingRefresh;
}

export function notifyUnauthorized() {
	if (unauthorizedNotified) return;
	const loginWithRedirect = handlers?.loginWithRedirect;
	if (typeof loginWithRedirect !== "function") return;
	unauthorizedNotified = true;
	try {
		const result = loginWithRedirect();
		if (result && typeof result.catch === "function") {
			result.catch(() => {});
		}
	} catch {
		return;
	}
}
