import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@emailjs/browser", () => ({
	default: {
		sendForm: vi.fn().mockResolvedValue({ status: 200 }),
	},
}));

import * as api from "../lib/api.js";
import { ApiError } from "../lib/api.js";
import { backendUrl } from "../config.js";
import {
	resetAuthTokenHandlers,
	setAuthTokenHandlers,
} from "../lib/authToken.js";
import {
	fetchQuote,
	fetchStockDetails,
	searchSymbol,
} from "../MainDashboard/CompanyFinancials/utils/api/stock-api.js";

function mockResponse(body, { status = 200, headers = {} } = {}) {
	const text =
		body === undefined
			? ""
			: typeof body === "string"
				? body
				: JSON.stringify(body);
	const headerMap = new Map(
		Object.entries(headers).map(([key, value]) => [
			key.toLowerCase(),
			String(value),
		])
	);
	return {
		ok: status >= 200 && status < 300,
		status,
		headers: {
			get: (name) => headerMap.get(String(name).toLowerCase()) ?? null,
		},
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

function installAuth({ token = "token-1" } = {}) {
	const getAccessTokenSilently = vi.fn().mockResolvedValue(token);
	const loginWithRedirect = vi.fn().mockResolvedValue(undefined);
	setAuthTokenHandlers({ getAccessTokenSilently, loginWithRedirect });
	return { getAccessTokenSilently, loginWithRedirect };
}

function forbiddenProviderPattern() {
	return new RegExp(
		[
			"finnhub\\.io",
			"financialmodelingprep\\.com",
			"paper-api\\.alpaca\\.markets",
			"data\\.alpaca\\.markets",
			["APCA", "API-"].join("-"),
		].join("|")
	);
}

describe("market proxy client", () => {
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
			"finnhubSearch",
			() => api.finnhubSearch("apple"),
			"/api/market/finnhub/search",
			"q",
			"apple",
		],
		[
			"finnhubProfile",
			() => api.finnhubProfile("AAPL"),
			"/api/market/finnhub/profile",
			"symbol",
			"AAPL",
		],
		[
			"finnhubQuote",
			() => api.finnhubQuote("AAPL"),
			"/api/market/finnhub/quote",
			"symbol",
			"AAPL",
		],
		[
			"fmpSearch",
			() => api.fmpSearch("apple"),
			"/api/market/fmp/search",
			"query",
			"apple",
		],
	])(
		"%s calls the backend market proxy with Bearer auth and no provider credentials",
		async (name, call, expectedPath, paramName, paramValue) => {
			installAuth();
			const fetchMock = vi
				.fn()
				.mockResolvedValue(mockResponse({ result: [] }));
			vi.stubGlobal("fetch", fetchMock);

			await call();

			expect(fetchMock).toHaveBeenCalledTimes(1);
			const [url, init] = fetchMock.mock.calls[0];
			expect(url.startsWith(`${backendUrl}/api/market/`)).toBe(true);
			const parsed = new URL(url, "http://localhost");
			expect(parsed.pathname).toBe(expectedPath);
			expect(parsed.searchParams.get(paramName)).toBe(paramValue);
			expect(parsed.searchParams.has("token")).toBe(false);
			expect(parsed.searchParams.has("apikey")).toBe(false);
			expect(parsed.host).not.toMatch(
				/(?:finnhub\.io|financialmodelingprep\.com)$/i
			);
			expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
			const headerNames = Object.keys(init.headers || {}).map((key) =>
				key.toLowerCase()
			);
			expect(headerNames).not.toContain("x-finnhub-token");
		}
	);

	it("POSTs getSentiment to the backend with a JSON body and returns a numeric score", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ symbol: "SPY", score: "0.68" }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getSentiment("SPY")).resolves.toBe(0.68);

		const [url, init] = fetchMock.mock.calls[0];
		expect(url).toBe(`${backendUrl}/api/market/sentiment`);
		expect(init.method).toBe("POST");
		expect(headerValue(init, "Content-Type")).toBe("application/json");
		expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
		expect(JSON.parse(init.body)).toEqual({ symbol: "SPY" });
		expect(init.body).not.toContain("0.68");
	});

	it("supports getSentiment signal shorthand and forwards caller headers", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ symbol: "SPY", score: 72.4 }));
		vi.stubGlobal("fetch", fetchMock);
		const controller = new AbortController();

		await expect(
			api.getSentiment(controller.signal)
		).resolves.toBe(72.4);

		const [, init] = fetchMock.mock.calls[0];
		expect(init.signal).toBe(controller.signal);
		expect(JSON.parse(init.body)).toEqual({ symbol: "SPY" });
	});

	it("returns null when the backend has no analyzable sentiment", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ symbol: "SPY", score: null }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getSentiment("SPY")).resolves.toBeNull();
	});

	it("rejects malformed sentiment responses with a canonical ApiError", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ symbol: "SPY", score: "not-a-number" }));
		vi.stubGlobal("fetch", fetchMock);

		const error = await api.getSentiment("SPY").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.kind).toBe("malformed");
		expect(error.code).toBe("INVALID_SENTIMENT");
		expect(error.message).toBe("Invalid sentiment response");
		expect(error.retryable).toBe(false);
	});

	it("surfaces backend market errors through ApiError", async () => {
		installAuth();
		const body = { error: "Upstream rate limit" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				mockResponse(body, {
					status: 429,
					headers: { "Retry-After": "5", "X-Request-Id": "req-7" },
				})
			);
		vi.stubGlobal("fetch", fetchMock);

		const error = await api.fmpSearch("apple").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(429);
		expect(error.message).toBe("Upstream rate limit");
		expect(error.data).toEqual(body);
		expect(error.retryAfterMs).toBe(5000);
		expect(error.requestId).toBe("req-7");
		expect(error.retryable).toBe(true);
	});

	it("CompanyFinancials stock-api wrappers target backend market routes", async () => {
		installAuth();
		const fetchMock = vi.fn().mockImplementation((url) => {
			if (url.includes("/search")) {
				return Promise.resolve(
					mockResponse({ result: [{ symbol: "AAPL" }] })
				);
			}
			if (url.includes("/profile")) {
				return Promise.resolve(mockResponse({ name: "Apple Inc" }));
			}
			return Promise.resolve(mockResponse({ c: 195.64 }));
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(searchSymbol("AAPL")).resolves.toEqual({
			result: [{ symbol: "AAPL" }],
		});
		await expect(fetchStockDetails("AAPL")).resolves.toEqual({
			name: "Apple Inc",
		});
		await expect(fetchQuote("AAPL")).resolves.toEqual({ c: 195.64 });

		const paths = fetchMock.mock.calls.map(
			([url]) => new URL(url, "http://localhost").pathname
		);
		expect(paths).toEqual([
			"/api/market/finnhub/search",
			"/api/market/finnhub/profile",
			"/api/market/finnhub/quote",
		]);
	});

	it("keeps WebD source free of direct provider hosts and private VITE vars", () => {
		const srcRoot = path.resolve(
			path.dirname(fileURLToPath(import.meta.url)),
			".."
		);
		const providerPattern = forbiddenProviderPattern();
		const vitePattern =
			/VITE_(?:SENTIMENT_API_URL|FINNHUB_API_KEY|FMP_API_KEY)/;
		const walk = (dir) => {
			const entries = fs.readdirSync(dir, { withFileTypes: true });
			return entries.flatMap((entry) => {
				const fullPath = path.join(dir, entry.name);
				if (entry.isDirectory()) {
					if (entry.name === "test") return [];
					return walk(fullPath);
				}
				if (!/\.(js|jsx|json|css)$/.test(entry.name)) return [];
				return [fullPath];
			});
		};
		const offenders = [];
		for (const file of walk(srcRoot)) {
			const content = fs.readFileSync(file, "utf8");
			const relative = path.relative(srcRoot, file);
			if (providerPattern.test(content)) {
				offenders.push(`${relative} contains a direct provider host`);
			}
			if (vitePattern.test(content)) {
				offenders.push(`${relative} reads a removed private VITE variable`);
			}
		}
		expect(offenders).toEqual([]);
	});
});
