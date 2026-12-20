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

const users = () => [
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

const token = (overrides = {}) =>
	fixture.token({
		sub: "auth0|a",
		email: "a@example.com",
		...overrides,
	});

const makeFactory = (overrides = {}) => {
	const calls = [];
	const factory = (options) => {
		calls.push({ keyId: options.keyId, secretKey: options.secretKey, paper: options.paper });
		return {
			getAccount: overrides.getAccount
				? () => overrides.getAccount(options)
				: async () => ({ account: options.keyId }),
			getClock: overrides.getClock
				? () => overrides.getClock(options)
				: async () => ({ clock: options.keyId }),
			getPortfolioHistory: overrides.getPortfolioHistory
				? (opts) => overrides.getPortfolioHistory(opts, options)
				: async (opts) => ({ history: opts, keyId: options.keyId }),
			getAccountActivities: overrides.getAccountActivities
				? (opts) => overrides.getAccountActivities(opts, options)
				: async (opts) => [{ activity: opts, keyId: options.keyId }],
		};
	};
	return { factory, calls };
};

const newsArticles = [
	{
		datetime: 1797585491,
		headline: "Company reports strong growth and beats estimates",
		summary: "Analysts applaud the strong quarter.",
	},
];

const makeApp = ({ factoryOverrides = {}, fetchImpl, configOverrides = {} } = {}) => {
	const { factory, calls } = makeFactory(factoryOverrides);
	const stores = createFakeStores({ users: users() });
	const fetchCalls = [];
	const mockFetch =
		fetchImpl ||
		(async (url, options = {}) => {
			fetchCalls.push({ url, options });
			return {
				ok: true,
				status: 200,
				async json() {
					return newsArticles;
				},
				async text() {
					return JSON.stringify(newsArticles);
				},
			};
		});
	const app = createApp({
		config: makeAuthConfig(fixture, {
			finnhubApiKey: "fh-test-key",
			alpacaPaper: true,
			...configOverrides,
		}),
		...stores,
		alpacaFactory: factory,
		fetchImpl: mockFetch,
	});
	return { app, factoryCalls: calls, fetchCalls };
};

test("/api/dashboard requires authentication", async () => {
	const { app } = makeApp();
	const res = await request(app).post("/api/dashboard").send({});
	assert.equal(res.status, 401);
	assert.deepEqual(res.body, { error: "Unauthorized" });
});

test("/api/dashboard returns live account, clock, history, activities and sentiment in one request", async () => {
	const { app, factoryCalls, fetchCalls } = makeApp();
	const res = await request(app)
		.post("/api/dashboard")
		.set("Authorization", `Bearer ${token()}`)
		.send({ username: "Maya" });
	assert.equal(res.status, 200);
	assert.equal(res.body.success, true);
	assert.deepEqual(res.body.account, { account: "key-a" });
	assert.deepEqual(res.body.clock, { clock: "key-a" });
	assert.deepEqual(res.body.portfolioHistory, {
		history: { period: "1M", timeframe: "1D" },
		keyId: "key-a",
	});
	assert.deepEqual(res.body.activities, [
		{
			activity: {
				activityTypes: "FILL",
				pageSize: 5,
				direction: "desc",
			},
			keyId: "key-a",
		},
	]);
	assert.equal(typeof res.body.sentiment, "number");
	assert.ok(res.body.sentiment > 0 && res.body.sentiment <= 1);
	assert.deepEqual(res.body.errors, {});
	assert.equal(factoryCalls.length, 1);
	assert.equal(factoryCalls[0].keyId, "key-a");
	assert.equal(factoryCalls[0].secretKey, "secret-a");
	assert.equal(factoryCalls[0].paper, true);
	assert.equal(fetchCalls.length, 1);
	assert.match(fetchCalls[0].url, /finnhub\.io\/api\/v1\/company-news/);
	assert.equal(JSON.stringify(res.body).includes("secret-a"), false);
});

test("/api/dashboard accepts a custom sentiment symbol and rejects invalid ones", async () => {
	const { app, fetchCalls } = makeApp();
	const custom = await request(app)
		.post("/api/dashboard")
		.set("Authorization", `Bearer ${token()}`)
		.send({ symbol: "aapl" });
	assert.equal(custom.status, 200);
	assert.equal(typeof custom.body.sentiment, "number");
	assert.match(fetchCalls.at(-1).url, /symbol=AAPL/);

	const invalid = await request(app)
		.post("/api/dashboard")
		.set("Authorization", `Bearer ${token()}`)
		.send({ symbol: "aa$pl" });
	assert.equal(invalid.status, 400);
	assert.deepEqual(invalid.body, { error: "Invalid symbol" });
});

test("/api/dashboard provisions a new Auth0 identity", async () => {
	const { app } = makeApp();
	const res = await request(app)
		.post("/api/dashboard")
		.set(
			"Authorization",
			`Bearer ${token({ sub: "auth0|new", email: "new@example.com" })}`
		)
		.send({ username: "New User" });
	assert.equal(res.status, 200);
	assert.equal(res.body.success, true);
	assert.equal(res.body.errors.account, "Alpaca keys are required");
	assert.equal(res.body.account, null);
	assert.equal(typeof res.body.sentiment, "number");
});

test("/api/dashboard reports missing user keys without failing the whole response", async () => {
	const { app, factoryCalls } = makeApp();
	const res = await request(app)
		.post("/api/dashboard")
		.set(
			"Authorization",
			`Bearer ${token({ sub: "auth0|c", email: "c@example.com" })}`
		)
		.send({});
	assert.equal(res.status, 200);
	assert.equal(factoryCalls.length, 0);
	for (const key of ["account", "clock", "portfolioHistory", "activities"]) {
		assert.equal(res.body.errors[key], "Alpaca keys are required");
	}
	assert.equal(typeof res.body.sentiment, "number");
});

test("/api/dashboard isolates upstream failures per section", async () => {
	const { app } = makeApp({
		factoryOverrides: {
			getAccount: async () => {
				throw new Error("upstream down");
			},
		},
		fetchImpl: async () => ({
			ok: false,
			status: 503,
			async text() {
				return "down";
			},
			async json() {
				return {};
			},
		}),
	});
	const res = await request(app)
		.post("/api/dashboard")
		.set("Authorization", `Bearer ${token()}`)
		.send({});
	assert.equal(res.status, 200);
	assert.equal(res.body.account, null);
	assert.equal(res.body.errors.account, "Alpaca request failed");
	assert.deepEqual(res.body.clock, { clock: "key-a" });
	assert.equal(res.body.sentiment, null);
	assert.equal(res.body.errors.sentiment, "Sentiment request failed");
});

test("/api/dashboard surfaces identity sync failures", async () => {
	const { app } = makeApp();
	const mismatch = await request(app)
		.post("/api/dashboard")
		.set("Authorization", `Bearer ${token()}`)
		.send({ email: "other@example.com" });
	assert.equal(mismatch.status, 403);
	assert.deepEqual(mismatch.body, { error: "Email mismatch" });

	const unverified = await request(app)
		.post("/api/dashboard")
		.set(
			"Authorization",
			`Bearer ${token({ email_verified: false })}`
		)
		.send({});
	assert.equal(unverified.status, 403);
	assert.deepEqual(unverified.body, { error: "Email not verified" });
});

test("/api/dashboard caches the live snapshot briefly in production", async () => {
	const { app, factoryCalls, fetchCalls } = makeApp({
		configOverrides: { nodeEnv: "production", dashboardCache: true },
	});
	const auth = ["Authorization", `Bearer ${token()}`];
	const first = await request(app)
		.post("/api/dashboard")
		.set(...auth)
		.send({});
	assert.equal(first.status, 200);
	assert.equal(first.headers["x-dashboard-cache"], undefined);
	assert.equal(factoryCalls.length, 1);
	assert.equal(fetchCalls.length, 1);

	const second = await request(app)
		.post("/api/dashboard")
		.set(...auth)
		.send({});
	assert.equal(second.status, 200);
	assert.equal(second.headers["x-dashboard-cache"], "HIT");
	assert.deepEqual(second.body, first.body);
	assert.equal(factoryCalls.length, 1);
	assert.equal(fetchCalls.length, 1);
	assert.ok(second.headers["server-timing"].includes("cache"));
});
