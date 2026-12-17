import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import {
	encryptSecret,
	parseEncryptionKey,
	secretFingerprint,
} from "../crypto.js";
import {
	createCaptureLogger,
	createJwksFixture,
	makeAuthConfig,
	TEST_ENCRYPTION_KEY,
} from "../test-support/auth-fixture.js";
import { createFakeStores } from "../test-support/fake-models.js";

let fixture;
const encryptionKey = parseEncryptionKey(TEST_ENCRYPTION_KEY);

before(async () => {
	fixture = await createJwksFixture();
});

after(async () => {
	await fixture?.close();
});

const enc = (plaintext, aad) =>
	encryptSecret(plaintext, { key: encryptionKey, keyId: "v1", aad });

const buildUsers = () => [
	{
		_id: "user-a",
		user: [
			{
				user_id: 1,
				email: "a@example.com",
				auth0Sub: "auth0|a",
				apiKey: enc("key-a", "user:1:apiKey"),
				apiSecretKey: enc("secret-a", "user:1:apiSecretKey"),
				apiKeyFingerprint: secretFingerprint("key-a", encryptionKey),
			},
		],
	},
	{
		_id: "user-b",
		user: [
			{
				user_id: 2,
				email: "b@example.com",
				auth0Sub: "auth0|b",
				apiKey: enc("key-b", "user:2:apiKey"),
				apiSecretKey: enc("secret-b", "user:2:apiSecretKey"),
				apiKeyFingerprint: secretFingerprint("key-b", encryptionKey),
			},
		],
	},
	{
		_id: "user-c",
		user: [
			{
				user_id: 3,
				email: "c@example.com",
				auth0Sub: "auth0|c",
			},
		],
	},
];

const tokenA = () => fixture.token({ sub: "auth0|a", email: "a@example.com" });
const tokenB = () => fixture.token({ sub: "auth0|b", email: "b@example.com" });
const tokenC = () => fixture.token({ sub: "auth0|c", email: "c@example.com" });
const bearer = (token) => ["Authorization", `Bearer ${token}`];

const makeFactory = (overrides = {}) => {
	const calls = [];
	const factory = (options) => {
		const client = {
			getAccount: async () => {
				calls.push({ method: "getAccount", args: [], keyId: options.keyId, options });
				return overrides.getAccount
					? overrides.getAccount(options)
					: { account: options.keyId };
			},
			getClock: async () => {
				calls.push({ method: "getClock", args: [], keyId: options.keyId, options });
				return overrides.getClock
					? overrides.getClock(options)
					: { clock: options.keyId };
			},
			getPositions: async () => {
				calls.push({ method: "getPositions", args: [], keyId: options.keyId, options });
				return overrides.getPositions
					? overrides.getPositions(options)
					: { positions: options.keyId };
			},
			getOrders: async (opts) => {
				calls.push({ method: "getOrders", args: [opts], keyId: options.keyId, options });
				return overrides.getOrders
					? overrides.getOrders(opts, options)
					: { orders: opts, keyId: options.keyId };
			},
			createOrder: async (order) => {
				calls.push({ method: "createOrder", args: [order], keyId: options.keyId, options });
				return overrides.createOrder
					? overrides.createOrder(order, options)
					: { id: "order-1", order, keyId: options.keyId };
			},
			cancelOrder: async (id) => {
				calls.push({ method: "cancelOrder", args: [id], keyId: options.keyId, options });
				return overrides.cancelOrder
					? overrides.cancelOrder(id, options)
					: { id, status: "canceled" };
			},
			getPortfolioHistory: async (opts) => {
				calls.push({ method: "getPortfolioHistory", args: [opts], keyId: options.keyId, options });
				return overrides.getPortfolioHistory
					? overrides.getPortfolioHistory(opts, options)
					: { history: opts, keyId: options.keyId };
			},
			getAccountActivities: async (opts) => {
				calls.push({ method: "getAccountActivities", args: [opts], keyId: options.keyId, options });
				return overrides.getAccountActivities
					? overrides.getAccountActivities(opts, options)
					: { activities: opts, keyId: options.keyId };
			},
		};
		return client;
	};
	return { factory, calls };
};

const makeApp = (factory, configOverrides = {}, extras = {}) => {
	const stores = createFakeStores({ users: buildUsers() });
	return createApp({
		config: makeAuthConfig(fixture, configOverrides),
		...stores,
		alpacaFactory: factory,
		...extras,
	});
};

test("all nine Alpaca routes return 401 without authentication", async () => {
	const { factory, calls } = makeFactory();
	const app = makeApp(factory, {
		apcaKeyId: "data-key",
		apcaSecretKey: "data-secret",
	});
	const requests = [
		() => request(app).get("/api/alpaca/account"),
		() => request(app).get("/api/alpaca/clock"),
		() => request(app).get("/api/alpaca/positions"),
		() => request(app).get("/api/alpaca/orders"),
		() =>
			request(app).post("/api/alpaca/orders").send({
				symbol: "AAPL",
				side: "buy",
				type: "market",
				time_in_force: "day",
				qty: 1,
			}),
		() => request(app).delete("/api/alpaca/orders/order-1"),
		() => request(app).get("/api/alpaca/account/portfolio/history"),
		() => request(app).get("/api/alpaca/account/activities"),
		() => request(app).get("/api/alpaca/bars/AAPL"),
	];
	for (const makeRequest of requests) {
		const res = await makeRequest();
		assert.equal(res.status, 401);
		assert.deepEqual(res.body, { error: "Unauthorized" });
	}
	assert.equal(calls.length, 0);
});

test("missing stored user keys return 409 without calling Alpaca", async () => {
	const { factory, calls } = makeFactory();
	const app = makeApp(factory);
	const routes = [
		() => request(app).get("/api/alpaca/account").set(...bearer(tokenC())),
		() => request(app).get("/api/alpaca/clock").set(...bearer(tokenC())),
		() => request(app).get("/api/alpaca/positions").set(...bearer(tokenC())),
		() => request(app).get("/api/alpaca/orders").set(...bearer(tokenC())),
		() =>
			request(app)
				.post("/api/alpaca/orders")
				.set(...bearer(tokenC()))
				.send({
					symbol: "AAPL",
					side: "buy",
					type: "market",
					time_in_force: "day",
					qty: 1,
				}),
		() =>
			request(app)
				.delete("/api/alpaca/orders/order-1")
				.set(...bearer(tokenC())),
		() =>
			request(app)
				.get("/api/alpaca/account/portfolio/history")
				.set(...bearer(tokenC())),
		() =>
			request(app)
				.get("/api/alpaca/account/activities")
				.set(...bearer(tokenC())),
	];
	for (const makeRequest of routes) {
		const res = await makeRequest();
		assert.equal(res.status, 409);
		assert.deepEqual(res.body, { error: "Alpaca keys are required" });
	}
	assert.equal(calls.length, 0);
});

test("per-user keys isolate account, clock, positions and orders between users", async () => {
	const { factory, calls } = makeFactory();
	const app = makeApp(factory);

	const accountA = await request(app)
		.get("/api/alpaca/account")
		.set(...bearer(tokenA()));
	assert.equal(accountA.status, 200);
	assert.deepEqual(accountA.body, { account: "key-a" });
	assert.deepEqual(calls.at(-1).options, {
		keyId: "key-a",
		secretKey: "secret-a",
		paper: true,
	});

	const clockB = await request(app)
		.get("/api/alpaca/clock")
		.set(...bearer(tokenB()));
	assert.equal(clockB.status, 200);
	assert.deepEqual(clockB.body, { clock: "key-b" });
	assert.deepEqual(calls.at(-1).options, {
		keyId: "key-b",
		secretKey: "secret-b",
		paper: true,
	});

	const positionsA = await request(app)
		.get("/api/alpaca/positions")
		.set(...bearer(tokenA()));
	assert.equal(positionsA.status, 200);
	assert.deepEqual(positionsA.body, { positions: "key-a" });

	const ordersB = await request(app)
		.get("/api/alpaca/orders?status=open&limit=50&direction=desc&symbols=AAPL,MSFT")
		.set(...bearer(tokenB()));
	assert.equal(ordersB.status, 200);
	assert.deepEqual(calls.at(-1).args, [
		{ status: "open", limit: 50, direction: "desc", symbols: "AAPL,MSFT" },
	]);
	assert.equal(calls.at(-1).keyId, "key-b");

	const paperOff = makeApp(factory, { alpacaPaper: false });
	await request(paperOff)
		.get("/api/alpaca/account")
		.set(...bearer(tokenA()));
	assert.equal(calls.at(-1).options.paper, false);
});

test("GET /api/alpaca/orders rejects invalid query parameters without calling Alpaca", async () => {
	const { factory, calls } = makeFactory();
	const app = makeApp(factory);
	const invalidQueries = [
		"status=bogus",
		"limit=0",
		"limit=501",
		"limit=abc",
		"direction=up",
		"symbols=aapl",
		"symbols=TOOLONGSYMBOLX",
		"symbols=",
	];
	for (const query of invalidQueries) {
		const beforeCount = calls.length;
		const res = await request(app)
			.get(`/api/alpaca/orders?${query}`)
			.set(...bearer(tokenA()));
		assert.equal(res.status, 400);
		assert.equal(calls.length, beforeCount);
	}
});

test("POST /api/alpaca/orders validates strictly and passes only allowlisted fields", async () => {
	const { factory, calls } = makeFactory();
	const app = makeApp(factory);

	const validOrders = [
		{
			body: {
				symbol: "AAPL",
				side: "buy",
				type: "market",
				time_in_force: "day",
				qty: 1,
			},
			expected: {
				symbol: "AAPL",
				side: "buy",
				type: "market",
				time_in_force: "day",
				qty: 1,
			},
		},
		{
			body: {
				symbol: "MSFT",
				side: "sell",
				type: "limit",
				time_in_force: "gtc",
				qty: 2,
				limit_price: 100.5,
			},
			expected: {
				symbol: "MSFT",
				side: "sell",
				type: "limit",
				time_in_force: "gtc",
				qty: 2,
				limit_price: 100.5,
			},
		},
		{
			body: {
				symbol: "TSLA",
				side: "buy",
				type: "stop",
				time_in_force: "day",
				qty: 3,
				stop_price: 200,
			},
			expected: {
				symbol: "TSLA",
				side: "buy",
				type: "stop",
				time_in_force: "day",
				qty: 3,
				stop_price: 200,
			},
		},
		{
			body: {
				symbol: "NVDA",
				side: "sell",
				type: "stop_limit",
				time_in_force: "day",
				notional: 250,
				stop_price: 100,
				limit_price: 99,
			},
			expected: {
				symbol: "NVDA",
				side: "sell",
				type: "stop_limit",
				time_in_force: "day",
				notional: 250,
				stop_price: 100,
				limit_price: 99,
			},
		},
	];
	for (const { body, expected } of validOrders) {
		const res = await request(app)
			.post("/api/alpaca/orders")
			.set(...bearer(tokenA()))
			.send(body);
		assert.equal(res.status, 200);
		assert.deepEqual(calls.at(-1).args, [expected]);
		assert.equal(calls.at(-1).keyId, "key-a");
		assert.equal(JSON.stringify(res.body).includes("secret-a"), false);
	}

	const base = {
		symbol: "AAPL",
		side: "buy",
		type: "market",
		time_in_force: "day",
		qty: 1,
	};
	const invalidOrders = [
		{ ...base, symbol: "aapl" },
		{ ...base, symbol: "TOOLONGSYMBOLX" },
		{ ...base, symbol: "AA$PL" },
		{ ...base, side: "hold" },
		{ ...base, type: "stop_market" },
		{ ...base, time_in_force: "gtd" },
		{ ...base, qty: 0 },
		{ ...base, qty: -5 },
		{ ...base, qty: "1" },
		{ ...base, notional: 100 },
		{ symbol: "AAPL", side: "buy", type: "market", time_in_force: "day" },
		{
			symbol: "AAPL",
			side: "buy",
			type: "market",
			time_in_force: "day",
			notional: 0,
		},
		{ ...base, type: "limit" },
		{ ...base, type: "stop" },
		{
			...base,
			type: "stop_limit",
			stop_price: 100,
		},
		{ ...base, apiKey: "forged-key" },
		{ ...base, email: "other@example.com" },
		{ ...base, userId: 2 },
	];
	for (const body of invalidOrders) {
		const beforeCount = calls.length;
		const res = await request(app)
			.post("/api/alpaca/orders")
			.set(...bearer(tokenA()))
			.send(body);
		assert.equal(res.status, 400);
		assert.deepEqual(res.body, { error: "Invalid order" });
		assert.equal(calls.length, beforeCount);
	}
});

test("cancel, portfolio history and activities sanitize inputs and pass through", async () => {
	const { factory, calls } = makeFactory();
	const app = makeApp(factory);

	const canceled = await request(app)
		.delete("/api/alpaca/orders/order-123")
		.set(...bearer(tokenA()));
	assert.equal(canceled.status, 200);
	assert.deepEqual(canceled.body, { id: "order-123", status: "canceled" });
	assert.deepEqual(calls.at(-1).args, ["order-123"]);

	const beforeBadCancel = calls.length;
	const badCancel = await request(app)
		.delete("/api/alpaca/orders/bad%20id")
		.set(...bearer(tokenA()));
	assert.equal(badCancel.status, 400);
	assert.equal(calls.length, beforeBadCancel);

	const history = await request(app)
		.get(
			"/api/alpaca/account/portfolio/history?period=1M&timeframe=1D&date_start=2026-01-01&date_end=2026-02-01&extended_hours=true"
		)
		.set(...bearer(tokenA()));
	assert.equal(history.status, 200);
	assert.deepEqual(calls.at(-1).args, [
		{
			period: "1M",
			timeframe: "1D",
			date_start: "2026-01-01",
			date_end: "2026-02-01",
			extended_hours: true,
		},
	]);

	for (const query of [
		"period=1X",
		"timeframe=2W",
		"date_start=not-a-date",
		"extended_hours=maybe",
	]) {
		const beforeCount = calls.length;
		const bad = await request(app)
			.get(`/api/alpaca/account/portfolio/history?${query}`)
			.set(...bearer(tokenA()));
		assert.equal(bad.status, 400);
		assert.equal(calls.length, beforeCount);
	}

	const activities = await request(app)
		.get(
			"/api/alpaca/account/activities?activity_types=FILL,TRD&date=2026-01-02&after=2026-01-01T00%3A00%3A00Z&until=2026-01-03T00%3A00%3A00Z&direction=asc&page_size=50&page_token=abc"
		)
		.set(...bearer(tokenA()));
	assert.equal(activities.status, 200);
	assert.deepEqual(calls.at(-1).args, [
		{
			activityTypes: ["FILL", "TRD"],
			date: "2026-01-02",
			after: "2026-01-01T00:00:00Z",
			until: "2026-01-03T00:00:00Z",
			direction: "asc",
			pageSize: 50,
			pageToken: "abc",
		},
	]);

	for (const query of [
		"activity_types=fill",
		"page_size=0",
		"page_size=101",
		"direction=sideways",
		"date=bad-date",
	]) {
		const beforeCount = calls.length;
		const bad = await request(app)
			.get(`/api/alpaca/account/activities?${query}`)
			.set(...bearer(tokenA()));
		assert.equal(bad.status, 400);
		assert.equal(calls.length, beforeCount);
	}
});

test("bars route uses server data credentials only and validates symbols", async () => {
	const fetchCalls = [];
	const fetchImpl = async (url, options) => {
		fetchCalls.push({ url, options });
		return {
			ok: true,
			json: async () => ({ bars: { AAPL: { c: 100 } } }),
		};
	};
	const { factory, calls } = makeFactory();
	const app = makeApp(
		factory,
		{ apcaKeyId: "data-key", apcaSecretKey: "data-secret" },
		{ fetchImpl }
	);

	const res = await request(app)
		.get("/api/alpaca/bars/AAPL")
		.set(...bearer(tokenA()));
	assert.equal(res.status, 200);
	assert.deepEqual(res.body, { bars: { AAPL: { c: 100 } } });
	assert.equal(fetchCalls.length, 1);
	assert.equal(
		fetchCalls[0].url,
		"https://data.alpaca.markets/v2/stocks/AAPL/bars/latest?feed=iex"
	);
	assert.equal(
		fetchCalls[0].options.headers["APCA-API-KEY-ID"],
		"data-key"
	);
	assert.equal(
		fetchCalls[0].options.headers["APCA-API-SECRET-KEY"],
		"data-secret"
	);
	assert.equal(JSON.stringify(fetchCalls[0]).includes("key-a"), false);
	assert.equal(JSON.stringify(fetchCalls[0]).includes("secret-a"), false);
	assert.equal(calls.length, 0);

	for (const symbol of ["aapl", "AA$PL", "TOOLONGSYMBOLX"]) {
		const beforeCount = fetchCalls.length;
		const bad = await request(app)
			.get(`/api/alpaca/bars/${symbol}`)
			.set(...bearer(tokenA()));
		assert.equal(bad.status, 400);
		assert.deepEqual(bad.body, { error: "Invalid symbol" });
		assert.equal(fetchCalls.length, beforeCount);
	}

	const noDataCreds = makeApp(factory, {}, { fetchImpl });
	const missing = await request(noDataCreds)
		.get("/api/alpaca/bars/AAPL")
		.set(...bearer(tokenA()));
	assert.equal(missing.status, 503);
	assert.equal(fetchCalls.length, 1);
});

test("upstream Alpaca failures return generic 502 without leaking secrets", async () => {
	const sentinel = "SENTINEL-ALPACA-SECRET";
	const { logger, raw } = createCaptureLogger();
	const upstreamError = new Error(`upstream failed with ${sentinel}`);
	upstreamError.response = {
		status: 503,
		data: { code: "market_closed", detail: sentinel },
		config: { headers: { Authorization: `Bearer ${sentinel}` } },
	};
	const { factory } = makeFactory({
		getAccount: async () => {
			throw upstreamError;
		},
	});
	const app = makeApp(factory, {}, { logger });
	const res = await request(app)
		.get("/api/alpaca/account")
		.set(...bearer(tokenA()));
	assert.equal(res.status, 502);
	assert.deepEqual(res.body, { error: "Alpaca request failed" });
	assert.equal(JSON.stringify(res.body).includes(sentinel), false);
	assert.equal(raw().includes(sentinel), false);
	assert.ok(raw().includes("market_closed"));

	const fetchImpl = async () => ({
		ok: false,
		status: 429,
		json: async () => ({ message: sentinel }),
	});
	const barsApp = makeApp(
		factory,
		{ apcaKeyId: "data-key", apcaSecretKey: "data-secret" },
		{ fetchImpl, logger }
	);
	const barsRes = await request(barsApp)
		.get("/api/alpaca/bars/AAPL")
		.set(...bearer(tokenA()));
	assert.equal(barsRes.status, 502);
	assert.deepEqual(barsRes.body, { error: "Alpaca request failed" });
	assert.equal(raw().includes(sentinel), false);
});
