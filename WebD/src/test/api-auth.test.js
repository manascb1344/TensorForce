import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@emailjs/browser", () => ({
	default: {
		sendForm: vi.fn().mockResolvedValue({ status: 200 }),
	},
}));

import emailjs from "@emailjs/browser";
import * as api from "../lib/api.js";
import { ApiError } from "../lib/api.js";
import { backendUrl } from "../config.js";
import {
	resetAuthTokenHandlers,
	setAuthTokenHandlers,
} from "../lib/authToken.js";

function mockResponse(
	body,
	{ status = 200, ok = status >= 200 && status < 300 } = {}
) {
	const text =
		body === undefined
			? ""
			: typeof body === "string"
				? body
				: JSON.stringify(body);
	return {
		ok,
		status,
		text: vi.fn().mockResolvedValue(text),
	};
}

function headerValue(init, name) {
	const headers = init?.headers || {};
	const key = Object.keys(headers).find(
		(candidate) => candidate.toLowerCase() === name.toLowerCase()
	);
	return key ? headers[key] : undefined;
}

function installAuthHandlers({ token = "token-1", refresh = "token-2" } = {}) {
	const getAccessTokenSilently = vi.fn((options) => {
		if (options?.cacheMode === "off") {
			return Promise.resolve(refresh);
		}
		return Promise.resolve(token);
	});
	const loginWithRedirect = vi.fn().mockResolvedValue(undefined);
	setAuthTokenHandlers({
		getAccessTokenSilently,
		loginWithRedirect,
	});
	return { getAccessTokenSilently, loginWithRedirect };
}

function refreshCalls(auth) {
	return auth.getAccessTokenSilently.mock.calls.filter(
		([options]) => options?.cacheMode === "off"
	).length;
}

function abortError() {
	const error = new Error("Aborted");
	error.name = "AbortError";
	return error;
}

describe("api auth pipeline", () => {
	beforeEach(() => {
		resetAuthTokenHandlers();
		vi.clearAllMocks();
	});

	afterEach(() => {
		resetAuthTokenHandlers();
		vi.unstubAllGlobals();
	});

	it.each([
		[
			"authenticate",
			(options) => api.authenticate({ username: "u" }, options),
			"/api/authenticate",
			"POST",
		],
		[
			"getNews",
			(options) => api.getNews(options),
			"/news",
			undefined,
		],
		[
			"fetchModels",
			(options) => api.fetchModels(options),
			"/api/fetchModelDetails",
			undefined,
		],
		[
			"addModel",
			(options) => api.addModel({ model_name: "m" }, options),
			"/api/models/add",
			"POST",
		],
		[
			"getKeys",
			(options) => api.getKeys("a@example.com", options),
			"/api/keys/a%40example.com",
			undefined,
		],
		[
			"updateKeys",
			(options) => api.updateKeys({ apiKey: "k" }, options),
			"/api/updateKeys",
			"PUT",
		],
		[
			"getBuyers",
			(options) => api.getBuyers(42, options),
			"/api/models/buyers/42",
			undefined,
		],
		[
			"addBuyer",
			(options) => api.addBuyer(42, { foo: "bar" }, options),
			"/api/models/buyers/add/42",
			"POST",
		],
		[
			"getAccount",
			(options) => api.getAccount(options),
			"/api/alpaca/account",
			undefined,
		],
		[
			"getClock",
			(options) => api.getClock(options),
			"/api/alpaca/clock",
			undefined,
		],
		[
			"getPositions",
			(options) => api.getPositions(options),
			"/api/alpaca/positions",
			undefined,
		],
		[
			"getOrders",
			(options) => api.getOrders({}, options),
			"/api/alpaca/orders?status=all&limit=100",
			undefined,
		],
		[
			"submitOrder",
			(options) =>
				api.submitOrder(
					{
						symbol: "MSFT",
						side: "buy",
						type: "market",
						time_in_force: "day",
						qty: 1,
					},
					options
				),
			"/api/alpaca/orders",
			"POST",
		],
		[
			"getActivities",
			(options) => api.getActivities({}, options),
			"/api/alpaca/account/activities",
			undefined,
		],
		[
			"getPortfolioHistory",
			(options) => api.getPortfolioHistory({}, options),
			"/api/alpaca/account/portfolio/history",
			undefined,
		],
		[
			"getLatestBar",
			(options) => api.getLatestBar("msft", options),
			"/api/alpaca/bars/MSFT",
			undefined,
		],
	])(
		"%s sends Authorization Bearer and preserves caller headers and signal",
		async (name, call, expectedPath, expectedMethod) => {
			const auth = installAuthHandlers();
			const fetchMock = vi
				.fn()
				.mockResolvedValue(mockResponse({ success: true }));
			vi.stubGlobal("fetch", fetchMock);
			const signal = new AbortController().signal;

			const result = await call({
				signal,
				headers: { "X-Custom": "yes" },
			});

			expect(result).toEqual({ success: true });
			expect(fetchMock).toHaveBeenCalledTimes(1);
			const [url, init] = fetchMock.mock.calls[0];
			expect(url.endsWith(expectedPath)).toBe(true);
			expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
			expect(headerValue(init, "X-Custom")).toBe("yes");
			expect(init.signal).toBe(signal);
			expect(init.method).toBe(expectedMethod);
			if (expectedMethod) {
				expect(headerValue(init, "Content-Type")).toBe(
					"application/json"
				);
			}
			expect(auth.getAccessTokenSilently).toHaveBeenCalled();
		}
	);

	it("proceeds without Authorization when no token is available", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse([{ model_id: 1 }]));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.fetchModels()).resolves.toEqual([{ model_id: 1 }]);
		const [, init] = fetchMock.mock.calls[0];
		expect(headerValue(init, "Authorization")).toBeUndefined();
	});

	it("proceeds without Authorization when the token handler returns null", async () => {
		setAuthTokenHandlers({
			getAccessTokenSilently: vi.fn().mockResolvedValue(null),
		});
		const fetchMock = vi.fn().mockResolvedValue(mockResponse([]));
		vi.stubGlobal("fetch", fetchMock);

		await api.fetchModels();
		expect(
			headerValue(fetchMock.mock.calls[0][1], "Authorization")
		).toBeUndefined();
	});

	it.each([
		[
			"finnhubSearch",
			() => api.finnhubSearch("apple"),
			"/api/market/finnhub/search?q=apple",
		],
		[
			"finnhubProfile",
			() => api.finnhubProfile("AAPL"),
			"/api/market/finnhub/profile?symbol=AAPL",
		],
		[
			"finnhubQuote",
			() => api.finnhubQuote("AAPL"),
			"/api/market/finnhub/quote?symbol=AAPL",
		],
		[
			"fmpSentiment",
			() => api.fmpSentiment("AAPL"),
			"/api/market/fmp/social-sentiment?symbol=AAPL",
		],
		[
			"fmpSearch",
			() => api.fmpSearch("apple"),
			"/api/market/fmp/search?query=apple",
		],
	])(
		"%s calls the backend market proxy with Bearer auth and no provider credentials",
		async (name, call, expectedPath) => {
			installAuthHandlers();
			const fetchMock = vi
				.fn()
				.mockResolvedValue(mockResponse({ ok: true }));
			vi.stubGlobal("fetch", fetchMock);

			await call();

			expect(fetchMock).toHaveBeenCalledTimes(1);
			const [url, init] = fetchMock.mock.calls[0];
			expect(url).toBe(`${backendUrl}${expectedPath}`);
			const parsed = new URL(url, "http://localhost");
			expect(parsed.searchParams.has("token")).toBe(false);
			expect(parsed.searchParams.has("apikey")).toBe(false);
			expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
			expect(headerValue(init, "X-Finnhub-Token")).toBeUndefined();
		}
	);

	it("getSentiment POSTs to the backend market proxy and returns a numeric score", async () => {
		installAuthHandlers();
		const fetchMock = vi.fn().mockResolvedValue(
			mockResponse({ symbol: "SPY", score: "0.5" })
		);
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getSentiment("SPY")).resolves.toBe(0.5);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe(`${backendUrl}/api/market/sentiment`);
		expect(init.method).toBe("POST");
		expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
		expect(headerValue(init, "Content-Type")).toBe("application/json");
		expect(JSON.parse(init.body)).toEqual({ symbol: "SPY" });
	});

	it("sendContactEmail never receives an Authorization header", async () => {
		const auth = installAuthHandlers();
		const form = document.createElement("form");

		await api.sendContactEmail(form);

		expect(emailjs.sendForm).toHaveBeenCalledTimes(1);
		expect(JSON.stringify(emailjs.sendForm.mock.calls[0])).not.toContain(
			"Authorization"
		);
		expect(JSON.stringify(emailjs.sendForm.mock.calls[0])).not.toContain(
			"token-1"
		);
		expect(auth.getAccessTokenSilently).not.toHaveBeenCalled();
	});

	it("refreshes once and retries a backend Unauthorized challenge", async () => {
		const auth = installAuthHandlers({
			token: "old-token",
			refresh: "new-token",
		});
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				mockResponse({ error: "Unauthorized" }, { status: 401 })
			)
			.mockResolvedValueOnce(mockResponse({ success: true }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getKeys("a@example.com")).resolves.toEqual({
			success: true,
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(
			headerValue(fetchMock.mock.calls[0][1], "Authorization")
		).toBe("Bearer old-token");
		expect(
			headerValue(fetchMock.mock.calls[1][1], "Authorization")
		).toBe("Bearer new-token");
		expect(refreshCalls(auth)).toBe(1);
		expect(auth.getAccessTokenSilently).toHaveBeenNthCalledWith(2, {
			cacheMode: "off",
		});
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("notifies login once and throws 401 when retry still returns Unauthorized", async () => {
		const auth = installAuthHandlers({
			token: "old-token",
			refresh: "new-token",
		});
		const unauthorized = { error: "Unauthorized" };
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				mockResponse(unauthorized, { status: 401 })
			)
			.mockResolvedValueOnce(
				mockResponse(unauthorized, { status: 401 })
			);
		vi.stubGlobal("fetch", fetchMock);

		const error = await api.fetchModels().catch((err) => err);
		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({
			status: 401,
			data: unauthorized,
			authExpired: true,
		});
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(refreshCalls(auth)).toBe(1);
		expect(auth.loginWithRedirect).toHaveBeenCalledTimes(1);
	});

	it("notifies login once and throws 401 when refresh fails", async () => {
		const auth = installAuthHandlers();
		auth.getAccessTokenSilently.mockImplementation((options) => {
			if (options?.cacheMode === "off") {
				return Promise.reject(new Error("refresh failed"));
			}
			return Promise.resolve("token-1");
		});
		const unauthorized = { error: "Unauthorized" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(unauthorized, { status: 401 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.fetchModels()).rejects.toMatchObject({
			status: 401,
			data: unauthorized,
		});
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(auth.loginWithRedirect).toHaveBeenCalledTimes(1);
	});

	it("dedupes login notifications across concurrent persistent 401s", async () => {
		const auth = installAuthHandlers();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				mockResponse({ error: "Unauthorized" }, { status: 401 })
			);
		vi.stubGlobal("fetch", fetchMock);

		const results = await Promise.allSettled([
			api.fetchModels(),
			api.getNews(),
		]);

		expect(
			results.every(
				(result) =>
					result.status === "rejected" &&
					result.reason.status === 401
			)
		).toBe(true);
		expect(auth.loginWithRedirect).toHaveBeenCalledTimes(1);
	});

	it("does not refresh or login for upstream /news 401", async () => {
		const auth = installAuthHandlers();
		const body = { message: "Upstream news request failed" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(body, { status: 401 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getNews()).rejects.toMatchObject({
			status: 401,
			data: body,
		});
		expect(refreshCalls(auth)).toBe(0);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("does not refresh or login for legacy authenticate Invalid credentials 401", async () => {
		const auth = installAuthHandlers();
		const body = { success: false, message: "Invalid credentials" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(body, { status: 401 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(
			api.authenticate({ email: "a@example.com" })
		).rejects.toMatchObject({ status: 401, data: body });
		expect(refreshCalls(auth)).toBe(0);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("does not refresh or login when no bearer token was attached", async () => {
		const getAccessTokenSilently = vi.fn().mockResolvedValue(null);
		const loginWithRedirect = vi.fn();
		setAuthTokenHandlers({
			getAccessTokenSilently,
			loginWithRedirect,
		});
		const body = { error: "Unauthorized" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(body, { status: 401 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getKeys("a@example.com")).rejects.toMatchObject({
			status: 401,
		});
		expect(
			headerValue(fetchMock.mock.calls[0][1], "Authorization")
		).toBeUndefined();
		expect(getAccessTokenSilently).not.toHaveBeenCalledWith({
			cacheMode: "off",
		});
		expect(loginWithRedirect).not.toHaveBeenCalled();
	});

	it("refreshes once for a backend market proxy 401 challenge", async () => {
		const auth = installAuthHandlers({
			token: "old-token",
			refresh: "new-token",
		});
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				mockResponse({ error: "Unauthorized" }, { status: 401 })
			)
			.mockResolvedValueOnce(
				mockResponse([{ stocktwitsSentiment: 0.5 }])
			);
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.fmpSentiment("AAPL")).resolves.toEqual([
			{ stocktwitsSentiment: 0.5 },
		]);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(
			headerValue(fetchMock.mock.calls[1][1], "Authorization")
		).toBe("Bearer new-token");
		expect(refreshCalls(auth)).toBe(1);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("surfaces 403 without refreshing or logging in", async () => {
		const auth = installAuthHandlers();
		const body = { error: "Forbidden" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(body, { status: 403 }));
		vi.stubGlobal("fetch", fetchMock);

		const error = await api.updateKeys({ apiKey: "k" }).catch((err) => err);
		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({
			status: 403,
			data: body,
			message: "Forbidden",
			kind: "http",
			retryable: false,
			authExpired: false,
		});
		expect(refreshCalls(auth)).toBe(0);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("preserves AbortError and signal on fetch rejection", async () => {
		const auth = installAuthHandlers();
		const error = abortError();
		const fetchMock = vi.fn().mockRejectedValue(error);
		vi.stubGlobal("fetch", fetchMock);
		const controller = new AbortController();

		await expect(
			api.getNews({ signal: controller.signal })
		).rejects.toBe(error);
		expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
		expect(refreshCalls(auth)).toBe(0);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("preserves AbortError thrown while reading the response body", async () => {
		installAuthHandlers();
		const error = abortError();
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			status: 200,
			text: vi.fn().mockRejectedValue(error),
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.fetchModels()).rejects.toBe(error);
	});
});
