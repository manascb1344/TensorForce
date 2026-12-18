import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { getConfig, validateConfig } from "../config.js";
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
			sentimentApiUrl: "http://sentiment.test/get_sentiment",
			upstreamTimeoutMs: 1500,
			...config,
		}),
		...stores,
		fetchImpl,
		logger,
	});
	return { app, calls };
};

test("all market routes return 401 without authentication", async () => {
	const { app, calls } = marketApp();
	const routes = [
		() => request(app).get("/api/market/finnhub/search?q=apple"),
		() => request(app).get("/api/market/finnhub/profile?symbol=AAPL"),
		() => request(app).get("/api/market/finnhub/quote?symbol=AAPL"),
		() => request(app).get("/api/market/fmp/social-sentiment?symbol=AAPL"),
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

test("FMP routes append the server apikey parameter and pass through JSON", async () => {
	const social = [{ stocktwitsSentiment: 0.68 }];
	const search = [{ symbol: "NVDA" }];
	const { app, calls } = marketApp({
		responder: (url) =>
			url.includes("social-sentiment")
				? jsonResponse(200, social)
				: jsonResponse(200, search),
	});

	const sentiment = await request(app)
		.get("/api/market/fmp/social-sentiment?symbol=AAPL&apikey=caller-key")
		.set(...bearer());
	assert.equal(sentiment.status, 200);
	assert.deepEqual(sentiment.body, social);

	const fmpSearch = await request(app)
		.get("/api/market/fmp/search?query=nv&apikey=caller-key")
		.set(...bearer());
	assert.equal(fmpSearch.status, 200);
	assert.deepEqual(fmpSearch.body, search);

	assert.deepEqual(
		calls.map((call) => call.url),
		[
			"https://financialmodelingprep.com/api/v4/historical/social-sentiment?symbol=AAPL&page=0&apikey=fmp-test-key",
			"https://financialmodelingprep.com/api/v3/search?query=nv&limit=1&exchange=NYSE&apikey=fmp-test-key",
		]
	);
	for (const call of calls) {
		assert.equal(call.options.method, "GET");
		assert.equal(call.options.signal instanceof AbortSignal, true);
		assert.equal(call.url.includes("caller-key"), false);
	}
	for (const body of [sentiment.body, fmpSearch.body]) {
		assert.equal(JSON.stringify(body).includes("fmp-test-key"), false);
	}
});

test("POST /api/market/sentiment posts JSON and parses finite numeric text", async () => {
	const { app, calls } = marketApp({
		responder: () => textResponse(200, " 72.4\n"),
	});
	const res = await request(app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(res.status, 200);
	assert.deepEqual(res.body, { symbol: "AAPL", score: 72.4 });
	assert.equal(calls.length, 1);
	assert.equal(calls[0].url, "http://sentiment.test/get_sentiment");
	assert.equal(calls[0].options.method, "POST");
	assert.equal(calls[0].options.headers["Content-Type"], "application/json");
	assert.deepEqual(JSON.parse(calls[0].options.body), { symbol: "AAPL" });
	assert.equal(String(calls[0].options.body).includes("fmp-test-key"), false);
	assert.equal(calls[0].url.includes("fmp-test-key"), false);

	const zero = marketApp({ responder: () => textResponse(200, "0") });
	const zeroRes = await request(zero.app)
		.post("/api/market/sentiment")
		.set(...bearer())
		.send({ symbol: "AAPL" });
	assert.equal(zeroRes.status, 200);
	assert.deepEqual(zeroRes.body, { symbol: "AAPL", score: 0 });

	for (const body of ["not-a-number", "", "Infinity"]) {
		const malformed = marketApp({ responder: () => textResponse(200, body) });
		const bad = await request(malformed.app)
			.post("/api/market/sentiment")
			.set(...bearer())
			.send({ symbol: "AAPL" });
		assert.equal(bad.status, 502);
		assert.deepEqual(bad.body, { error: "Sentiment request failed" });
	}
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
				.get("/api/market/fmp/social-sentiment?symbol=aapl")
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
		config: { finnhubApiKey: "", fmpApiKey: "", sentimentApiUrl: "" },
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
					.get("/api/market/fmp/social-sentiment?symbol=AAPL")
					.set(...bearer()),
			"FMP is not configured",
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
			"Sentiment is not configured",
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
	const sentimentUrl = "http://sentiment.sentinel.invalid/get_sentiment";
	const { logger, raw } = createCaptureLogger();
	const upstreamError = new Error(
		`failed ${finnhubKey} ${fmpKey} ${sentimentUrl}`
	);
	const { app } = marketApp({
		config: {
			finnhubApiKey: finnhubKey,
			fmpApiKey: fmpKey,
			sentimentApiUrl: sentimentUrl,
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
		sentimentUrl,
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
		assert.deepEqual(timeouts, [1500, 1500, 1500]);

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

test("getConfig reads market proxy env vars without requiring them", () => {
	const defaults = getConfig({ NODE_ENV: "development" });
	assert.equal(defaults.finnhubApiKey, "");
	assert.equal(defaults.fmpApiKey, "");
	assert.equal(defaults.sentimentApiUrl, "");
	assert.equal(defaults.upstreamTimeoutMs, 8000);

	const configured = getConfig({
		NODE_ENV: "production",
		AUTH0_DOMAIN: "tenant.example.com",
		AUTH0_AUDIENCE: "https://tensorforce-api",
		API_KEY_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
		CORS_ORIGINS: "https://tensorforce.example.com",
		FINNHUB_API_KEY: " fh-key ",
		FMP_API_KEY: " fmp-key ",
		SENTIMENT_API_URL: " http://ml-news:5050/get_sentiment ",
		UPSTREAM_TIMEOUT_MS: "1500",
	});
	assert.equal(configured.finnhubApiKey, "fh-key");
	assert.equal(configured.fmpApiKey, "fmp-key");
	assert.equal(configured.sentimentApiUrl, "http://ml-news:5050/get_sentiment");
	assert.equal(configured.upstreamTimeoutMs, 1500);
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
