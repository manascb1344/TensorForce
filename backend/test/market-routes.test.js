import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { createApp } from "../app.js";
import { getConfig, validateConfig } from "../config.js";
import { createMarketRouter, sentimentLabel, summarizeSentimentArticles } from "../market.js";
import {
	createCaptureLogger,
	createJwksFixture,
	makeAuthConfig,
	TEST_ENCRYPTION_KEY,
} from "../test-support/auth-fixture.js";
import { createFakeStores } from "../test-support/fake-models.js";

let fixture;

before(async () => {
	fixture = await createJwksFixture();
});

after(async () => {
	await fixture?.close();
});

const bearer = () => {
	const token = fixture.token({ sub: "auth0|a", email: "a@example.com" });
	return ["Authorization", `Bearer ${token}`];
};

const jsonResponse = (status, body, { ok = status >= 200 && status < 300 } = {}) => ({
	ok,
	status,
	headers: new Headers({ "content-type": "application/json" }),
	async json() {
		return body;
	},
	async text() {
		return typeof body === "string" ? body : JSON.stringify(body);
	},
});

const textResponse = (status, body, { ok = status >= 200 && status < 300 } = {}) => ({
	ok,
	status,
	headers: new Headers({ "content-type": "text/plain" }),
	async text() {
		return body;
	},
	async json() {
		return JSON.parse(body);
	},
});

const marketApp = ({ config = {}, responder, logger } = {}) => {
	const calls = [];
	const fetchImpl = async (url, options = {}) => {
		calls.push({ url, options });
		return responder
			? responder(url, options)
			: jsonResponse(200, {});
	};
	const stores = createFakeStores();
	const app = createApp({
		config: makeAuthConfig(fixture, {
			finnhubApiKey: "fh-test-key",
			fmpApiKey: "fmp-test-key",
			upstreamTimeoutMs: 1500,
			...config,
		}),
		...stores,
		fetchImpl,
		logger,
	});
	return { app, calls };
};

const createClock = (start = 1000) => {
	let current = start;
	return {
		now: () => current,
		advance: (ms) => {
			current += ms;
		},
	};
};

const marketRouterApp = ({ config = {}, responder, logger, now } = {}) => {
	const calls = [];
	const fetchImpl = async (url, options = {}) => {
		calls.push({ url, options });
		return responder
			? responder(url, options)
			: jsonResponse(200, {});
	};
	const app = express();
	app.use(express.json());
	app.use(
		"/api/market",
		createMarketRouter({
			config: {
				finnhubApiKey: "fh-test-key",
				fmpApiKey: "fmp-test-key",
				upstreamTimeoutMs: 1500,
				...config,
			},
			fetchImpl,
			logger,
			now,
		})
	);
	return { app, calls };
};

test("all market routes return 401 without authentication", async () => {
	const { app, calls } = marketApp();
	const routes = [
		() => request(app).get("/api/market/finnhub/search?q=apple"),
		() => request(app).get("/api/market/finnhub/profile?symbol=AAPL"),
		() => request(app).get("/api/market/finnhub/quote?symbol=AAPL"),
		() => request(app).get("/api/market/fmp/search?query=apple"),
		() => request(app).post("/api/market/sentiment").send({ symbol: "AAPL" }),
	];
	for (const makeRequest of routes) {
		const res = await makeRequest();
		assert.equal(res.status, 401);
		assert.deepEqual(res.body, { error: "Unauthorized" });
	}
	assert.equal(calls.length, 0);
});

test("Finnhub routes use fixed upstream URLs and the token header", async () => {
	const payloads = {
		search: { result: [{ symbol: "AAPL", description: "Apple Inc" }] },
		profile: { name: "Apple Inc", finnhubIndustry: "Technology" },
		quote: { c: 195.64, d: 1.32 },
	};
	const { app, calls } = marketApp({
		responder: (url) => {
			if (url.includes("/search?")) return jsonResponse(200, payloads.search);
			if (url.includes("/stock/profile2?")) {
				return jsonResponse(200, payloads.profile);
			}
			return jsonResponse(200, payloads.quote);
		},
	});

	const search = await request(app)
		.get("/api/market/finnhub/search?q=apple&token=caller-token&apikey=caller-key")
		.set(...bearer());
	assert.equal(search.status, 200);
	assert.deepEqual(search.body, payloads.search);

	const profile = await request(app)
		.get("/api/market/finnhub/profile?symbol=AAPL&token=caller-token")
		.set(...bearer());
	assert.equal(profile.status, 200);
	assert.deepEqual(profile.body, payloads.profile);

	const quote = await request(app)
		.get("/api/market/finnhub/quote?symbol=AAPL&apikey=caller-key")
		.set(...bearer());
	assert.equal(quote.status, 200);
	assert.deepEqual(quote.body, payloads.quote);

	assert.deepEqual(
		calls.map((call) => call.url),
		[
			"https://finnhub.io/api/v1/search?q=apple",
			"https://finnhub.io/api/v1/stock/profile2?symbol=AAPL",
			"https://finnhub.io/api/v1/quote?symbol=AAPL",
		]
	);
	for (const call of calls) {
		assert.equal(call.options.method, "GET");
		assert.equal(call.options.headers["X-Finnhub-Token"], "fh-test-key");
		assert.equal(call.url.includes("fh-test-key"), false);
		assert.equal(call.url.includes("caller-token"), false);
		assert.equal(call.url.includes("caller-key"), false);
	}
	for (const body of [search.body, profile.body, quote.body]) {
		assert.equal(JSON.stringify(body).includes("fh-test-key"), false);
	}
});

test("FMP search uses stable endpoints, server apikey, and name fallback", async () => {
	const search = [
		{ symbol: "NVDA", name: "NVIDIA Corporation", currency: "USD" },
	];
	const { app, calls } = marketApp({
		responder: () => jsonResponse(200, search),
	});

	const fmpSearch = await request(app)
		.get("/api/market/fmp/search?query=nv&apikey=caller-key")
		.set(...bearer());
	assert.equal(fmpSearch.status, 200);
	assert.deepEqual(fmpSearch.body, search);
	assert.deepEqual(
		calls.map((call) => call.url),
		[
			"https://financialmodelingprep.com/stable/search-symbol?query=nv&limit=1&apikey=fmp-test-key",
		]
	);
	assert.equal(calls[0].options.method, "GET");
	assert.equal(calls[0].options.signal instanceof AbortSignal, true);
	assert.equal(calls[0].url.includes("caller-key"), false);
	assert.equal(JSON.stringify(fmpSearch.body).includes("fmp-test-key"), false);

	const fallback = marketApp({
		responder: (url) =>
			url.includes("/search-symbol?")
				? jsonResponse(200, [])
				: jsonResponse(200, [
						{ symbol: "APC.DE", currency: "EUR" },
						{ symbol: "AAPL", name: "Apple Inc.", currency: "USD" },
					]),
	});
	const fallbackRes = await request(fallback.app)
		.get("/api/market/fmp/search?query=apple")
		.set(...bearer());
	assert.equal(fallbackRes.status, 200);
	assert.deepEqual(fallbackRes.body, [
		{ symbol: "AAPL", name: "Apple Inc.", currency: "USD" },
	]);
	assert.deepEqual(
		fallback.calls.map((call) => call.url),
		[
			"https://financialmodelingprep.com/stable/search-symbol?query=apple&limit=1&apikey=fmp-test-key",
			"https://financialmodelingprep.com/stable/search-name?query=apple&limit=10&apikey=fmp-test-key",
		]
	);
	assert.equal(
		JSON.stringify(fallbackRes.body).includes("fmp-test-key"),
		false
	);
});

test("POST /api/market/sentiment computes live Finnhub news sentiment", async () => {
	const articles = [
		{
			datetime: 1797585491,
			headline: "Company reports strong growth and beats estimates",
			summary: "Analysts applaud the strong quarter.",
		},
	];
	const { app, calls } = marketApp({
		responder: () => jsonResponse(200, articles),
	});
	const res = await request(app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(res.status, 200);
	assert.equal(res.body.symbol, "AAPL");
	assert.equal(typeof res.body.score, "number");
	assert.ok(res.body.score > 0.5 && res.body.score <= 1);
	assert.equal(calls.length, 1);
	const upstream = new URL(calls[0].url);
	assert.equal(upstream.origin + upstream.pathname, "https://finnhub.io/api/v1/company-news");
	assert.equal(upstream.searchParams.get("symbol"), "AAPL");
	assert.ok(upstream.searchParams.get("from"));
	assert.ok(upstream.searchParams.get("to"));
	assert.equal(upstream.searchParams.has("token"), false);
	assert.equal(calls[0].options.method, "GET");
	assert.equal(calls[0].options.headers["X-Finnhub-Token"], "fh-test-key");
	assert.equal(calls[0].options.signal instanceof AbortSignal, true);
	assert.equal(calls[0].url.includes("fh-test-key"), false);

	const cached = await request(app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(cached.status, 200);
	assert.equal(cached.body.score, res.body.score);
	assert.equal(calls.length, 1);

	for (const payload of [[], [{ headline: "   ", summary: "" }]]) {
		const empty = marketApp({ responder: () => jsonResponse(200, payload) });
		const bad = await request(empty.app)
			.post("/api/market/sentiment")
			.set(...bearer())
			.send({ symbol: "AAPL" });
		assert.equal(bad.status, 200);
		assert.equal(bad.body.symbol, "AAPL");
		assert.equal(bad.body.score, null);
		assert.equal(bad.body.label, "Unavailable");
		assert.equal(bad.body.articleCount, 0);
	}

	const malformed = marketApp({
		responder: () => jsonResponse(200, { nope: true }),
	});
	const malformedRes = await request(malformed.app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(malformedRes.status, 502);
	assert.deepEqual(malformedRes.body, { error: "Sentiment request failed" });
});

test("sentiment summary keeps neutral articles, dedupes headlines and weights recency", () => {
	assert.equal(sentimentLabel(0.2), "Negative");
	assert.equal(sentimentLabel(0.4), "Neutral");
	assert.equal(sentimentLabel(0.6), "Positive");
	assert.equal(sentimentLabel(null), "Unavailable");

	const analyzer = {
		analyze(text) {
			if (text.includes("good")) return { comparative: 1, score: 1 };
			if (text.includes("bad")) return { comparative: -1, score: -1 };
			return { comparative: 0, score: 0 };
		},
	};
	const nowMs = Date.UTC(2026, 11, 20);
	const recent = Math.floor(nowMs / 1000);
	const old = Math.floor((nowMs - 14 * 24 * 60 * 60 * 1000) / 1000);

	const neutral = summarizeSentimentArticles(
		[
			{ datetime: recent, headline: "Company holds annual meeting" },
			{ datetime: recent, headline: "  Company   holds ANNUAL meeting " },
		],
		analyzer,
		undefined,
		nowMs
	);
	assert.equal(neutral.articleCount, 1);
	assert.equal(neutral.score, 0.5);
	assert.equal(neutral.label, "Neutral");

	const mixed = summarizeSentimentArticles(
		[
			{ datetime: recent, headline: "good outcome" },
			{ datetime: recent, headline: "neutral event" },
		],
		analyzer,
		undefined,
		nowMs
	);
	assert.equal(mixed.score, 0.75);

	const weighted = summarizeSentimentArticles(
		[
			{ datetime: recent, headline: "good outcome" },
			{ datetime: old, headline: "bad outcome" },
		],
		analyzer,
		undefined,
		nowMs
	);
	assert.ok(weighted.score > 0.5 && weighted.score < 1);
});

test("market routes validate symbols and search queries before upstream calls", async () => {
	const { app, calls } = marketApp();
	const badSymbolRequests = [
		() =>
			request(app)
				.get("/api/market/finnhub/profile?symbol=aapl")
				.set(...bearer()),
		() => request(app).get("/api/market/finnhub/profile").set(...bearer()),
		() =>
			request(app)
				.get("/api/market/finnhub/quote?symbol=TOOLONGSYMBOLX")
				.set(...bearer()),
		() =>
			request(app)
				.get("/api/market/finnhub/quote?symbol=AA%24PL")
				.set(...bearer()),
		() =>
			request(app)
				.post("/api/market/sentiment")
				.set(...bearer())
				.send({ symbol: "aapl" }),
		() =>
			request(app)
				.post("/api/market/sentiment")
				.set(...bearer())
				.send({}),
		() =>
			request(app)
				.post("/api/market/sentiment")
				.set(...bearer())
				.send(["AAPL"]),
	];
	for (const makeRequest of badSymbolRequests) {
		const res = await makeRequest();
		assert.equal(res.status, 400);
		assert.deepEqual(res.body, { error: "Invalid symbol" });
	}

	const longQuery = "a".repeat(65);
	const badQueryRequests = [
		() => request(app).get("/api/market/finnhub/search").set(...bearer()),
		() =>
			request(app).get("/api/market/finnhub/search?q=%20%20").set(...bearer()),
		() =>
			request(app)
				.get(`/api/market/finnhub/search?q=${longQuery}`)
				.set(...bearer()),
		() => request(app).get("/api/market/fmp/search?query=").set(...bearer()),
		() =>
			request(app)
				.get(`/api/market/fmp/search?query=${longQuery}`)
				.set(...bearer()),
		() =>
			request(app).get("/api/market/finnhub/search?q=a&q=b").set(...bearer()),
	];
	for (const makeRequest of badQueryRequests) {
		const res = await makeRequest();
		assert.equal(res.status, 400);
		assert.deepEqual(res.body, { error: "Invalid query" });
	}
	assert.equal(calls.length, 0);

	const boundary = await request(app)
		.get(`/api/market/finnhub/search?q=${"a".repeat(64)}`)
		.set(...bearer());
	assert.equal(boundary.status, 200);
	assert.equal(calls.length, 1);
});

test("missing provider configuration returns 503 without calling upstream", async () => {
	const { app, calls } = marketApp({
		config: { finnhubApiKey: "", fmpApiKey: "" },
	});
	const cases = [
		[
			() =>
				request(app)
					.get("/api/market/finnhub/search?q=apple")
					.set(...bearer()),
			"Finnhub is not configured",
		],
		[
			() =>
				request(app)
					.get("/api/market/finnhub/profile?symbol=AAPL")
					.set(...bearer()),
			"Finnhub is not configured",
		],
		[
			() =>
				request(app)
					.get("/api/market/finnhub/quote?symbol=AAPL")
					.set(...bearer()),
			"Finnhub is not configured",
		],
		[
			() =>
				request(app)
					.get("/api/market/fmp/search?query=apple")
					.set(...bearer()),
			"FMP is not configured",
		],
		[
			() =>
				request(app)
					.post("/api/market/sentiment")
					.set(...bearer())
					.send({ symbol: "AAPL" }),
			"Finnhub is not configured",
		],
	];
	for (const [makeRequest, expectedError] of cases) {
		const res = await makeRequest();
		assert.equal(res.status, 503);
		assert.deepEqual(res.body, { error: expectedError });
	}
	assert.equal(calls.length, 0);
});

test("upstream rate limits and failures map to 429 and 502", async () => {
	const rateLimited = marketApp({
		responder: () => jsonResponse(429, { error: "too many" }, { ok: false }),
	});
	const rateLimitedRes = await request(rateLimited.app)
		.get("/api/market/finnhub/quote?symbol=AAPL")
		.set(...bearer());
	assert.equal(rateLimitedRes.status, 429);
	assert.deepEqual(rateLimitedRes.body, { error: "Upstream rate limit" });

	const fmpRateLimited = marketApp({
		responder: () => jsonResponse(429, { error: "too many" }, { ok: false }),
	});
	const fmpRateLimitedRes = await request(fmpRateLimited.app)
		.get("/api/market/fmp/search?query=apple")
		.set(...bearer());
	assert.equal(fmpRateLimitedRes.status, 429);
	assert.deepEqual(fmpRateLimitedRes.body, { error: "Upstream rate limit" });

	const failing = marketApp({
		responder: () => jsonResponse(500, { error: "boom" }, { ok: false }),
	});
	const failingRes = await request(failing.app)
		.get("/api/market/fmp/search?query=apple")
		.set(...bearer());
	assert.equal(failingRes.status, 502);
	assert.deepEqual(failingRes.body, { error: "FMP request failed" });

	const network = marketApp({
		responder: async () => {
			throw new Error("network down");
		},
	});
	const networkRes = await request(network.app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(networkRes.status, 502);
	assert.deepEqual(networkRes.body, { error: "Sentiment request failed" });

	const malformed = marketApp({
		responder: () => ({
			ok: true,
			status: 200,
			json: async () => {
				throw new SyntaxError("bad json");
			},
		}),
	});
	const malformedRes = await request(malformed.app)
		.get("/api/market/finnhub/profile?symbol=AAPL")
		.set(...bearer());
	assert.equal(malformedRes.status, 502);
	assert.deepEqual(malformedRes.body, { error: "Finnhub request failed" });

	const timeout = marketApp({
		responder: async () => {
			const error = new Error("The operation was aborted");
			error.name = "AbortError";
			throw error;
		},
	});
	const timeoutRes = await request(timeout.app)
		.get("/api/market/finnhub/quote?symbol=AAPL")
		.set(...bearer());
	assert.equal(timeoutRes.status, 502);
	assert.deepEqual(timeoutRes.body, { error: "Finnhub request failed" });

	const sentimentFailure = marketApp({
		responder: () => textResponse(503, "down", { ok: false }),
	});
	const sentimentFailureRes = await request(sentimentFailure.app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(sentimentFailureRes.status, 502);
	assert.deepEqual(sentimentFailureRes.body, { error: "Sentiment request failed" });
});

test("provider keys and upstream URLs never appear in responses or logs", async () => {
	const finnhubKey = "SENTINEL_FH_KEY_97";
	const fmpKey = "SENTINEL_FMP_KEY_97";
	const { logger, raw } = createCaptureLogger();
	const upstreamError = new Error(
		`failed ${finnhubKey} ${fmpKey}`
	);
	const { app } = marketApp({
		config: {
			finnhubApiKey: finnhubKey,
			fmpApiKey: fmpKey,
		},
		logger,
		responder: async (url) => {
			if (url.includes("finnhub.io")) throw upstreamError;
			if (url.includes("financialmodelingprep.com")) {
				return jsonResponse(502, { error: fmpKey }, { ok: false });
			}
			throw upstreamError;
		},
	});

	const responses = [
		await request(app)
			.get("/api/market/finnhub/quote?symbol=AAPL")
			.set(...bearer()),
		await request(app)
			.get("/api/market/fmp/search?query=apple")
			.set(...bearer()),
		await request(app)
			.post("/api/market/sentiment")
			.set(...bearer())
			.send({ symbol: "AAPL" }),
	];
	const forbidden = [
		finnhubKey,
		fmpKey,
		"finnhub.io",
		"financialmodelingprep.com",
	];
	for (const res of responses) {
		assert.equal(res.status, 502);
		const bodyText = JSON.stringify(res.body);
		for (const secret of forbidden) {
			assert.equal(bodyText.includes(secret), false);
		}
	}
	const logs = raw();
	for (const secret of forbidden) {
		assert.equal(logs.includes(secret), false);
	}
	assert.ok(logs.includes("Finnhub request failed"));
});

test("upstream requests use AbortSignal.timeout with configured and default timeouts", async () => {
	const originalTimeout = AbortSignal.timeout;
	const timeouts = [];
	AbortSignal.timeout = (ms) => {
		timeouts.push(ms);
		return originalTimeout.call(AbortSignal, ms);
	};
	try {
		const { app, calls } = marketApp();
		await request(app)
			.get("/api/market/finnhub/quote?symbol=AAPL")
			.set(...bearer());
		await request(app)
			.get("/api/market/fmp/search?query=apple")
			.set(...bearer());
		await request(app)
			.post("/api/market/sentiment")
			.set(...bearer())
			.send({ symbol: "AAPL" });
		for (const call of calls) {
			assert.equal(call.options.signal instanceof AbortSignal, true);
			assert.equal(typeof call.options.signal.aborted, "boolean");
		}
		assert.deepEqual(timeouts, [1500, 1500, 1500, 1500]);

		timeouts.length = 0;
		const defaultTimeout = marketApp({
			config: { upstreamTimeoutMs: undefined },
		});
		await request(defaultTimeout.app)
			.get("/api/market/finnhub/quote?symbol=AAPL")
			.set(...bearer());
		assert.deepEqual(timeouts, [8000]);
	} finally {
		AbortSignal.timeout = originalTimeout;
	}
});

test("market GET responses are cached with X-Cache headers and one upstream fetch", async () => {
	const clock = createClock();
	const quote = { c: 195.64, d: 1.32 };
	const search = [{ symbol: "NVDA", name: "NVIDIA Corporation" }];
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000 },
		now: clock.now,
		responder: (url) =>
			url.includes("finnhub.io")
				? jsonResponse(200, quote)
				: jsonResponse(200, search),
	});

	const first = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(first.status, 200);
	assert.equal(first.headers["x-cache"], "MISS");
	assert.deepEqual(first.body, quote);

	const second = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(second.status, 200);
	assert.equal(second.headers["x-cache"], "HIT");
	assert.deepEqual(second.body, quote);

	const fmpFirst = await request(app).get(
		"/api/market/fmp/search?query=nv"
	);
	assert.equal(fmpFirst.status, 200);
	assert.equal(fmpFirst.headers["x-cache"], "MISS");
	assert.deepEqual(fmpFirst.body, search);

	const fmpSecond = await request(app).get(
		"/api/market/fmp/search?query=nv"
	);
	assert.equal(fmpSecond.status, 200);
	assert.equal(fmpSecond.headers["x-cache"], "HIT");
	assert.deepEqual(fmpSecond.body, search);
	assert.equal(calls.length, 2);
});

test("FMP search name fallback stage is cached after the first request", async () => {
	const clock = createClock();
	const matches = [
		{ symbol: "AAPL", name: "Apple Inc.", currency: "USD" },
	];
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000 },
		now: clock.now,
		responder: (url) =>
			url.includes("/search-symbol?")
				? jsonResponse(200, [])
				: jsonResponse(200, matches),
	});

	const first = await request(app).get(
		"/api/market/fmp/search?query=apple"
	);
	assert.equal(first.status, 200);
	assert.equal(first.headers["x-cache"], "MISS");
	assert.deepEqual(first.body, matches);
	assert.equal(calls.length, 2);

	const second = await request(app).get(
		"/api/market/fmp/search?query=apple"
	);
	assert.equal(second.status, 200);
	assert.equal(second.headers["x-cache"], "HIT");
	assert.deepEqual(second.body, matches);
	assert.equal(calls.length, 2);
});

test("market cache keys separate providers, paths, and query values", async () => {
	const clock = createClock();
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000 },
		now: clock.now,
		responder: (url) => {
			if (url.includes("finnhub.io") && url.includes("/stock/profile2?")) {
				return jsonResponse(200, { name: "Apple Inc" });
			}
			if (url.includes("finnhub.io") && url.includes("symbol=AAPL")) {
				return jsonResponse(200, { symbol: "AAPL" });
			}
			if (url.includes("finnhub.io") && url.includes("symbol=MSFT")) {
				return jsonResponse(200, { symbol: "MSFT" });
			}
			if (url.includes("query=nv")) {
				return jsonResponse(200, [{ symbol: "NVDA" }]);
			}
			return jsonResponse(200, [{ symbol: "AAPL" }]);
		},
	});

	const quoteAapl = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	const quoteMsft = await request(app).get(
		"/api/market/finnhub/quote?symbol=MSFT"
	);
	const profileAapl = await request(app).get(
		"/api/market/finnhub/profile?symbol=AAPL"
	);
	const fmpNv = await request(app).get(
		"/api/market/fmp/search?query=nv&apikey=caller-one"
	);
	const fmpNvAgain = await request(app).get(
		"/api/market/fmp/search?query=nv&apikey=caller-two"
	);
	const fmpApple = await request(app).get(
		"/api/market/fmp/search?query=apple"
	);
	const quoteAaplAgain = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);

	for (const res of [
		quoteAapl,
		quoteMsft,
		profileAapl,
		fmpNv,
		fmpApple,
	]) {
		assert.equal(res.status, 200);
		assert.equal(res.headers["x-cache"], "MISS");
	}
	assert.equal(fmpNvAgain.status, 200);
	assert.equal(fmpNvAgain.headers["x-cache"], "HIT");
	assert.equal(quoteAaplAgain.status, 200);
	assert.equal(quoteAaplAgain.headers["x-cache"], "HIT");
	assert.deepEqual(quoteAapl.body, { symbol: "AAPL" });
	assert.deepEqual(quoteMsft.body, { symbol: "MSFT" });
	assert.deepEqual(profileAapl.body, { name: "Apple Inc" });
	assert.deepEqual(fmpNv.body, [{ symbol: "NVDA" }]);
	assert.deepEqual(fmpApple.body, [{ symbol: "AAPL" }]);
	assert.equal(calls.length, 5);
});

test("market cache is bounded by cacheMaxEntries", async () => {
	const clock = createClock();
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000, cacheMaxEntries: 2 },
		now: clock.now,
		responder: (url) =>
			jsonResponse(200, {
				symbol: new URL(url).searchParams.get("symbol"),
			}),
	});

	for (const symbol of ["AAPL", "MSFT", "TSLA"]) {
		const res = await request(app).get(
			`/api/market/finnhub/quote?symbol=${symbol}`
		);
		assert.equal(res.status, 200);
		assert.equal(res.headers["x-cache"], "MISS");
	}
	const evicted = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	const retained = await request(app).get(
		"/api/market/finnhub/quote?symbol=TSLA"
	);
	assert.equal(evicted.headers["x-cache"], "MISS");
	assert.equal(retained.headers["x-cache"], "HIT");
	assert.equal(calls.length, 4);
});

test("market cache entries expire after marketCacheTtlMs", async () => {
	const clock = createClock();
	let count = 0;
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 1000 },
		now: clock.now,
		responder: () => jsonResponse(200, { count: ++count }),
	});

	const miss = await request(app).get("/api/market/finnhub/quote?symbol=AAPL");
	assert.equal(miss.headers["x-cache"], "MISS");
	assert.deepEqual(miss.body, { count: 1 });

	clock.advance(999);
	const stillHit = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(stillHit.headers["x-cache"], "HIT");
	assert.deepEqual(stillHit.body, { count: 1 });

	clock.advance(1);
	const expired = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(expired.headers["x-cache"], "MISS");
	assert.deepEqual(expired.body, { count: 2 });

	const refreshed = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(refreshed.headers["x-cache"], "HIT");
	assert.deepEqual(refreshed.body, { count: 2 });
	assert.equal(calls.length, 2);
});

test("marketCacheTtlMs 0 disables caching", async () => {
	const clock = createClock();
	let count = 0;
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 0 },
		now: clock.now,
		responder: () => jsonResponse(200, { count: ++count }),
	});

	const first = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	const second = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(first.status, 200);
	assert.equal(first.headers["x-cache"], "MISS");
	assert.deepEqual(first.body, { count: 1 });
	assert.equal(second.status, 200);
	assert.equal(second.headers["x-cache"], "MISS");
	assert.deepEqual(second.body, { count: 2 });
	assert.equal(calls.length, 2);
});

test("market errors are never cached and retries fetch upstream again", async () => {
	const clock = createClock();
	let mode = "upstream";
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000 },
		now: clock.now,
		responder: () => {
			if (mode === "upstream") {
				return jsonResponse(502, { error: "boom" }, { ok: false });
			}
			if (mode === "rate") {
				return jsonResponse(429, { error: "limit" }, { ok: false });
			}
			if (mode === "parse") {
				return {
					ok: true,
					status: 200,
					async json() {
						throw new SyntaxError("bad json");
					},
				};
			}
			if (mode === "network") {
				throw new Error("network down");
			}
			return jsonResponse(200, { ok: true });
		},
	});

	const upstream = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(upstream.status, 502);
	assert.equal(upstream.headers["x-cache"], "MISS");

	mode = "rate";
	const rate = await request(app).get("/api/market/finnhub/quote?symbol=AAPL");
	assert.equal(rate.status, 429);
	assert.equal(rate.headers["x-cache"], "MISS");

	mode = "parse";
	const parse = await request(app).get("/api/market/finnhub/quote?symbol=AAPL");
	assert.equal(parse.status, 502);
	assert.equal(parse.headers["x-cache"], "MISS");

	mode = "network";
	const network = await request(app).get(
		"/api/market/finnhub/quote?symbol=AAPL"
	);
	assert.equal(network.status, 502);
	assert.equal(network.headers["x-cache"], "MISS");

	mode = "ok";
	const ok = await request(app).get("/api/market/finnhub/quote?symbol=AAPL");
	assert.equal(ok.status, 200);
	assert.equal(ok.headers["x-cache"], "MISS");
	assert.deepEqual(ok.body, { ok: true });

	const hit = await request(app).get("/api/market/finnhub/quote?symbol=AAPL");
	assert.equal(hit.status, 200);
	assert.equal(hit.headers["x-cache"], "HIT");
	assert.deepEqual(hit.body, { ok: true });
	assert.equal(calls.length, 5);
});

test("POST /api/market/sentiment is not market-cached while sentiment cache remains", async () => {
	const clock = createClock();
	const articles = [
		{
			datetime: 1797585491,
			headline: "Company reports strong growth and beats estimates",
			summary: "Analysts applaud the strong quarter.",
		},
	];
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000 },
		now: clock.now,
		responder: () => jsonResponse(200, articles),
	});

	const first = await request(app)
		.post("/api/market/sentiment")
		.send({ symbol: "AAPL" });
	assert.equal(first.status, 200);
	assert.equal(first.headers["x-cache"], undefined);
	assert.equal(first.body.symbol, "AAPL");
	assert.equal(typeof first.body.score, "number");
	assert.equal(calls.length, 1);

	const second = await request(app)
		.post("/api/market/sentiment")
		.send({ symbol: "AAPL" });
	assert.equal(second.status, 200);
	assert.equal(second.headers["x-cache"], undefined);
	assert.equal(second.body.score, first.body.score);
	assert.equal(calls.length, 1);

	const other = await request(app)
		.post("/api/market/sentiment")
		.send({ symbol: "MSFT" });
	assert.equal(other.status, 200);
	assert.equal(other.headers["x-cache"], undefined);
	assert.equal(calls.length, 2);
	assert.equal(
		new URL(calls[1].url).searchParams.get("symbol"),
		"MSFT"
	);
});

test("FMP 200 error payloads map to 502 without caching or leaking details", async () => {
	const fmpKey = "SENTINEL_FMP_KEY_RESIDUAL";
	const variants = [
		{ "Error Message": `Invalid API KEY ${fmpKey}` },
		{ Error: `Limit Reach ${fmpKey}` },
		[{ "Error Message": `Invalid API KEY ${fmpKey}` }],
		[{ symbol: "NVDA" }, { Error: `Quota exceeded ${fmpKey}` }],
	];

	for (const body of variants) {
		const clock = createClock();
		const { logger, raw } = createCaptureLogger();
		const { app, calls } = marketRouterApp({
			config: { marketCacheTtlMs: 30000, fmpApiKey: fmpKey },
			now: clock.now,
			logger,
			responder: () => jsonResponse(200, body),
		});

		const first = await request(app).get("/api/market/fmp/search?query=apple");
		assert.equal(first.status, 502);
		assert.equal(first.headers["x-cache"], "MISS");
		assert.deepEqual(first.body, { error: "FMP request failed" });
		assert.equal(JSON.stringify(first.body).includes(fmpKey), false);

		const second = await request(app).get(
			"/api/market/fmp/search?query=apple"
		);
		assert.equal(second.status, 502);
		assert.equal(second.headers["x-cache"], "MISS");
		assert.deepEqual(second.body, { error: "FMP request failed" });
		assert.equal(calls.length, 2);

		const logs = raw();
		assert.equal(logs.includes(fmpKey), false);
		assert.equal(logs.includes("financialmodelingprep.com"), false);
		assert.equal(logs.includes("Invalid API KEY"), false);
		assert.ok(logs.includes("FMP request failed"));
	}
});

test("FMP search-name stage 200 error maps to 502 without caching", async () => {
	const fmpKey = "SENTINEL_FMP_NAME_KEY";
	const clock = createClock();
	let nameMode = "error";
	const { logger, raw } = createCaptureLogger();
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000, fmpApiKey: fmpKey },
		now: clock.now,
		logger,
		responder: (url) => {
			if (url.includes("/search-symbol?")) return jsonResponse(200, []);
			if (nameMode === "error") {
				return jsonResponse(200, {
					"Error Message": `Invalid API KEY ${fmpKey}`,
				});
			}
			return jsonResponse(200, [
				{ symbol: "AAPL", name: "Apple Inc.", currency: "USD" },
			]);
		},
	});

	const first = await request(app).get("/api/market/fmp/search?query=apple");
	assert.equal(first.status, 502);
	assert.equal(first.headers["x-cache"], "MISS");
	assert.deepEqual(first.body, { error: "FMP request failed" });
	assert.equal(calls.length, 2);

	const second = await request(app).get("/api/market/fmp/search?query=apple");
	assert.equal(second.status, 502);
	assert.equal(second.headers["x-cache"], "MISS");
	assert.equal(calls.length, 3);

	nameMode = "ok";
	const recovered = await request(app).get(
		"/api/market/fmp/search?query=apple"
	);
	assert.equal(recovered.status, 200);
	assert.equal(recovered.headers["x-cache"], "MISS");
	assert.deepEqual(recovered.body, [
		{ symbol: "AAPL", name: "Apple Inc.", currency: "USD" },
	]);
	assert.equal(calls.length, 4);

	const hit = await request(app).get("/api/market/fmp/search?query=apple");
	assert.equal(hit.status, 200);
	assert.equal(hit.headers["x-cache"], "HIT");
	assert.equal(calls.length, 4);

	const logs = raw();
	assert.equal(logs.includes(fmpKey), false);
	assert.equal(logs.includes("financialmodelingprep.com"), false);
	assert.ok(logs.includes("FMP request failed"));
});

test("FMP responses with empty Error fields are treated as success and cached", async () => {
	const clock = createClock();
	const benign = [
		{ symbol: "AAPL", Error: "", "Error Message": "   " },
	];
	const { app, calls } = marketRouterApp({
		config: { marketCacheTtlMs: 30000 },
		now: clock.now,
		responder: () => jsonResponse(200, benign),
	});

	const first = await request(app).get("/api/market/fmp/search?query=apple");
	const second = await request(app).get("/api/market/fmp/search?query=apple");
	assert.equal(first.status, 200);
	assert.deepEqual(first.body, benign);
	assert.equal(first.headers["x-cache"], "MISS");
	assert.equal(second.headers["x-cache"], "HIT");
	assert.equal(calls.length, 1);
});

test("getConfig reads market proxy env vars without requiring them", () => {
	const defaults = getConfig({ NODE_ENV: "development" });
	assert.equal(defaults.finnhubApiKey, "");
	assert.equal(defaults.fmpApiKey, "");
	assert.equal(defaults.upstreamTimeoutMs, 8000);
	assert.equal(defaults.marketCacheTtlMs, 30000);

	const configured = getConfig({
		NODE_ENV: "production",
		AUTH0_DOMAIN: "tenant.example.com",
		AUTH0_AUDIENCE: "https://tensorforce-api",
		API_KEY_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
		CORS_ORIGINS: "https://tensorforce.example.com",
		FINNHUB_API_KEY: " fh-key ",
		FMP_API_KEY: " fmp-key ",
		UPSTREAM_TIMEOUT_MS: "1500",
		MARKET_CACHE_TTL_MS: "4500",
	});
	assert.equal(configured.finnhubApiKey, "fh-key");
	assert.equal(configured.fmpApiKey, "fmp-key");
	assert.equal(configured.upstreamTimeoutMs, 1500);
	assert.equal(configured.marketCacheTtlMs, 4500);
	assert.doesNotThrow(() => validateConfig(configured));

	const unset = getConfig({
		NODE_ENV: "production",
		AUTH0_DOMAIN: "tenant.example.com",
		AUTH0_AUDIENCE: "https://tensorforce-api",
		API_KEY_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
		CORS_ORIGINS: "https://tensorforce.example.com",
	});
	assert.doesNotThrow(() => validateConfig(unset));
});
