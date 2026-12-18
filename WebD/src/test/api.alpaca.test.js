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

function mockResponse(body, { status = 200 } = {}) {
	const text =
		body === undefined
			? ""
			: typeof body === "string"
				? body
				: JSON.stringify(body);
	return {
		ok: status >= 200 && status < 300,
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

function installAuth({ token = "token-1" } = {}) {
	const getAccessTokenSilently = vi.fn((options) => {
		if (options?.cacheMode === "off") {
			return Promise.resolve("token-2");
		}
		return Promise.resolve(token);
	});
	const loginWithRedirect = vi.fn().mockResolvedValue(undefined);
	setAuthTokenHandlers({ getAccessTokenSilently, loginWithRedirect });
	return { getAccessTokenSilently, loginWithRedirect };
}

const parseRequestUrl = (url) => new URL(url, "http://localhost");

function requestUrl(fetchMock, index = 0) {
	return parseRequestUrl(fetchMock.mock.calls[index][0]);
}

describe("Alpaca proxy client", () => {
	beforeEach(() => {
		resetAuthTokenHandlers();
		vi.clearAllMocks();
	});

	afterEach(() => {
		resetAuthTokenHandlers();
		vi.unstubAllGlobals();
	});

	it.each([
		["getAccount", () => api.getAccount(), "/api/alpaca/account", undefined],
		["getClock", () => api.getClock(), "/api/alpaca/clock", undefined],
		[
			"getPositions",
			() => api.getPositions(),
			"/api/alpaca/positions",
			undefined,
		],
		[
			"getOrders",
			() => api.getOrders(),
			"/api/alpaca/orders?status=all&limit=100",
			undefined,
		],
		[
			"submitOrder",
			() =>
				api.submitOrder({
					symbol: "AAPL",
					side: "buy",
					type: "market",
					time_in_force: "day",
					qty: 1,
				}),
			"/api/alpaca/orders",
			"POST",
		],
		[
			"getActivities",
			() => api.getActivities(),
			"/api/alpaca/account/activities",
			undefined,
		],
		[
			"getPortfolioHistory",
			() => api.getPortfolioHistory(),
			"/api/alpaca/account/portfolio/history",
			undefined,
		],
		[
			"getLatestBar",
			() => api.getLatestBar(" msft "),
			"/api/alpaca/bars/MSFT",
			undefined,
		],
	])(
		"%s calls the backend Alpaca proxy with Bearer auth and no direct Alpaca headers",
		async (name, call, expectedPath, expectedMethod) => {
			installAuth();
			const fetchMock = vi
				.fn()
				.mockResolvedValue(mockResponse({ ok: true }));
			vi.stubGlobal("fetch", fetchMock);

			await call();

			expect(fetchMock).toHaveBeenCalledTimes(1);
			const [url, init] = fetchMock.mock.calls[0];
			expect(url).toBe(`${backendUrl}${expectedPath}`);
			expect(parseRequestUrl(url).host).toBe(parseRequestUrl(backendUrl).host);
			expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
			const headerNames = Object.keys(init.headers || {}).map((key) =>
				key.toLowerCase()
			);
			expect(
				headerNames.some((key) => key.startsWith("apca-api-"))
			).toBe(false);
			if (expectedMethod) {
				expect(init.method).toBe(expectedMethod);
			}
		}
	);

	it("keeps the postOrder export alias", () => {
		expect(api.postOrder).toBe(api.submitOrder);
	});

	it("sends numeric qty and limit_price in the order JSON payload", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ id: "ord-1", status: "accepted" }));
		vi.stubGlobal("fetch", fetchMock);

		const order = {
			symbol: "AAPL",
			side: "buy",
			type: "limit",
			time_in_force: "day",
			qty: 2,
			limit_price: 195.64,
		};
		await api.submitOrder(order);

		const [, init] = fetchMock.mock.calls[0];
		expect(init.method).toBe("POST");
		expect(headerValue(init, "Content-Type")).toBe("application/json");
		const body = JSON.parse(init.body);
		expect(body).toEqual(order);
		expect(body).toHaveProperty("symbol", "AAPL");
		expect(body).toHaveProperty("side", "buy");
		expect(body).toHaveProperty("type", "limit");
		expect(body).toHaveProperty("time_in_force", "day");
		expect(typeof body.qty).toBe("number");
		expect(typeof body.limit_price).toBe("number");
	});

	it("uses order query defaults and honors overrides with signal support", async () => {
		installAuth();
		const fetchMock = vi.fn().mockResolvedValue(mockResponse([]));
		vi.stubGlobal("fetch", fetchMock);
		const controller = new AbortController();

		await api.getOrders({}, controller.signal);
		let url = requestUrl(fetchMock, 0);
		expect(url.pathname).toBe("/api/alpaca/orders");
		expect(url.searchParams.get("status")).toBe("all");
		expect(url.searchParams.get("limit")).toBe("100");
		expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);

		await api.getOrders(
			{
				status: "open",
				limit: 25,
				direction: "desc",
				symbols: "AAPL,MSFT",
			},
			controller.signal
		);
		url = requestUrl(fetchMock, 1);
		expect(url.pathname).toBe("/api/alpaca/orders");
		expect(url.searchParams.get("status")).toBe("open");
		expect(url.searchParams.get("limit")).toBe("25");
		expect(url.searchParams.get("direction")).toBe("desc");
		expect(url.searchParams.get("symbols")).toBe("AAPL,MSFT");
		expect(fetchMock.mock.calls[1][1].signal).toBe(controller.signal);
	});

	it("supports getActivities signal shorthand and serialized backend query keys", async () => {
		installAuth();
		const fetchMock = vi.fn().mockResolvedValue(mockResponse([]));
		vi.stubGlobal("fetch", fetchMock);
		const controller = new AbortController();

		await api.getActivities(controller.signal);
		let url = requestUrl(fetchMock, 0);
		expect(url.pathname).toBe("/api/alpaca/account/activities");
		expect(url.search).toBe("");
		expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);

		await api.getActivities(
			{
				activity_types: ["FILL", "DIV"],
				date: "2026-12-01",
				after: "2026-12-01T00:00:00Z",
				until: "2026-12-18T00:00:00Z",
				direction: "desc",
				page_size: 50,
				page_token: "page-1",
			},
			controller.signal
		);
		url = requestUrl(fetchMock, 1);
		expect(url.pathname).toBe("/api/alpaca/account/activities");
		expect(url.searchParams.get("activity_types")).toBe("FILL,DIV");
		expect(url.searchParams.get("date")).toBe("2026-12-01");
		expect(url.searchParams.get("after")).toBe("2026-12-01T00:00:00Z");
		expect(url.searchParams.get("until")).toBe("2026-12-18T00:00:00Z");
		expect(url.searchParams.get("direction")).toBe("desc");
		expect(url.searchParams.get("page_size")).toBe("50");
		expect(url.searchParams.get("page_token")).toBe("page-1");
		expect(fetchMock.mock.calls[1][1].signal).toBe(controller.signal);
	});

	it("forwards only supported portfolio history params without legacy report flags", async () => {
		installAuth();
		const fetchMock = vi.fn().mockResolvedValue(mockResponse({}));
		vi.stubGlobal("fetch", fetchMock);
		const controller = new AbortController();

		await api.getPortfolioHistory({}, controller.signal);
		let url = requestUrl(fetchMock, 0);
		expect(url.pathname).toBe("/api/alpaca/account/portfolio/history");
		expect(url.searchParams.has("intraday_reporting")).toBe(false);
		expect(url.searchParams.has("pnl_reset")).toBe(false);
		expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);

		await api.getPortfolioHistory(
			{
				period: "1A",
				timeframe: "1D",
				date_start: "2026-01-01",
				date_end: "2026-12-18",
				extended_hours: true,
				intraday_reporting: "market_hours",
				pnl_reset: "per_day",
			},
			controller.signal
		);
		url = requestUrl(fetchMock, 1);
		expect(url.pathname).toBe("/api/alpaca/account/portfolio/history");
		expect(url.searchParams.get("period")).toBe("1A");
		expect(url.searchParams.get("timeframe")).toBe("1D");
		expect(url.searchParams.get("date_start")).toBe("2026-01-01");
		expect(url.searchParams.get("date_end")).toBe("2026-12-18");
		expect(url.searchParams.get("extended_hours")).toBe("true");
		expect(url.searchParams.has("intraday_reporting")).toBe(false);
		expect(url.searchParams.has("pnl_reset")).toBe(false);
		expect(fetchMock.mock.calls[1][1].signal).toBe(controller.signal);
	});

	it("returns the raw bars response and sends no feed or APCA headers", async () => {
		installAuth();
		const raw = { bars: { MSFT: { c: 420.5, h: 421.3 } } };
		const fetchMock = vi.fn().mockResolvedValue(mockResponse(raw));
		vi.stubGlobal("fetch", fetchMock);
		const controller = new AbortController();

		await expect(
			api.getLatestBar(" msft ", controller.signal)
		).resolves.toEqual(raw);

		const [url, init] = fetchMock.mock.calls[0];
		const parsed = parseRequestUrl(url);
		expect(parsed.pathname).toBe("/api/alpaca/bars/MSFT");
		expect(parsed.search).toBe("");
		expect(init.signal).toBe(controller.signal);
		expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
		const headerNames = Object.keys(init.headers || {}).map((key) =>
			key.toLowerCase()
		);
		expect(
			headerNames.some((key) => key.startsWith("apca-api-"))
		).toBe(false);
	});

	it.each([
		[
			"400",
			400,
			{ error: "Invalid order" },
			() =>
				api.submitOrder({
					symbol: "AAPL",
					side: "buy",
					type: "market",
					time_in_force: "day",
					qty: "2",
				}),
			"Invalid order",
		],
		[
			"401",
			401,
			{ error: "Unauthorized" },
			() => api.getAccount(),
			"Unauthorized",
		],
		[
			"409",
			409,
			{ error: "Alpaca keys are required" },
			() => api.getPositions(),
			"Alpaca keys are required",
		],
		[
			"502",
			502,
			{ error: "Alpaca request failed" },
			() => api.getClock(),
			"Alpaca request failed",
		],
	])(
		"preserves the %s backend error envelope",
		async (label, status, body, call, message) => {
			const fetchMock = vi
				.fn()
				.mockResolvedValue(mockResponse(body, { status }));
			vi.stubGlobal("fetch", fetchMock);

			const error = await call().catch((err) => err);
			expect(error).toBeInstanceOf(ApiError);
			expect(error).toMatchObject({
				status,
				message,
				data: body,
			});
			expect(fetchMock).toHaveBeenCalledTimes(1);
		}
	);

	it("refreshes once on a backend 401 challenge for Alpaca endpoints", async () => {
		const auth = installAuth({ token: "token-1" });
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				mockResponse({ error: "Unauthorized" }, { status: 401 })
			)
			.mockResolvedValueOnce(mockResponse({ equity: "100" }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getAccount()).resolves.toEqual({ equity: "100" });
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(
			headerValue(fetchMock.mock.calls[0][1], "Authorization")
		).toBe("Bearer token-1");
		expect(
			headerValue(fetchMock.mock.calls[1][1], "Authorization")
		).toBe("Bearer token-2");
		expect(
			auth.getAccessTokenSilently.mock.calls.some(
				([options]) => options?.cacheMode === "off"
			)
		).toBe(true);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("keeps WebD source free of direct Alpaca configuration, headers, and hosts", () => {
		const srcRoot = path.resolve(
			path.dirname(fileURLToPath(import.meta.url)),
			".."
		);
		const forbidden = [
			["VITE", "ALPACA"].join("_"),
			["APCA", "API-"].join("-"),
			["paper-api", "alpaca", "markets"].join("."),
			["data", "alpaca", "markets"].join("."),
		];
		const walk = (dir) => {
			const entries = fs.readdirSync(dir, { withFileTypes: true });
			return entries.flatMap((entry) => {
				const fullPath = path.join(dir, entry.name);
				if (entry.isDirectory()) return walk(fullPath);
				if (!/\.(js|jsx|json|md|css)$/.test(entry.name)) return [];
				return [fullPath];
			});
		};
		const offenders = [];
		for (const file of walk(srcRoot)) {
			const content = fs.readFileSync(file, "utf8");
			for (const token of forbidden) {
				if (content.includes(token)) {
					offenders.push(
						`${path.relative(srcRoot, file)} contains ${token}`
					);
				}
			}
		}
		expect(offenders).toEqual([]);
	});
});
