import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { getConfig } from "../config.js";
import { createLogger } from "../src/utils/logger.js";
import { createMetrics } from "../src/utils/metrics.js";

const TEST_ENCRYPTION_KEY = "a1b2c3d4".repeat(8);

const baseConfig = {
	apiKeyEncryptionKey: TEST_ENCRYPTION_KEY,
	corsOrigins: [],
	alpacaKeyId: "",
	alpacaSecretKey: "",
	apcaKeyId: "",
	apcaSecretKey: "",
	logLevel: "debug",
	logBodies: false,
	metricsEnabled: true,
	cacheTtlMs: 30000,
	cacheMaxEntries: 200,
	newsCacheTtlMs: 60000,
	bodyLimit: "100kb",
	shutdownTimeoutMs: 1000,
};

const captureLogger = () => {
	const chunks = [];
	const stream = {
		write(chunk) {
			chunks.push(String(chunk));
			return true;
		},
	};
	const logger = createLogger({ level: "debug", stream, service: "test" });
	const raw = () => chunks.join("");
	const entries = () =>
		raw()
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line));
	return { logger, raw, entries };
};

test("getConfig provides safe defaults for partial env", () => {
	const config = getConfig({});
	assert.equal(config.logLevel, "info");
	assert.equal(config.logBodies, false);
	assert.equal(config.metricsEnabled, true);
	assert.equal(config.cacheTtlMs, 30000);
	assert.equal(config.cacheMaxEntries, 200);
	assert.equal(config.newsCacheTtlMs, 60000);
	assert.equal(config.bodyLimit, "100kb");
	assert.equal(config.shutdownTimeoutMs, 10000);
	assert.equal(config.mongoServerSelectionTimeoutMs, 10000);
	assert.equal(config.mongoMaxPoolSize, 10);
	assert.equal(config.auth0ClaimNamespace, "");
});

test("getConfig trims AUTH0_CLAIM_NAMESPACE", () => {
	const config = getConfig({
		AUTH0_CLAIM_NAMESPACE: "  https://claims.example.com/  ",
	});
	assert.equal(config.auth0ClaimNamespace, "https://claims.example.com/");
});

test("request ids are propagated or generated and completion is logged", async () => {
	const { logger, entries } = captureLogger();
	const app = createApp({ config: baseConfig, logger });
	const res = await request(app)
		.get("/health")
		.set("X-Request-Id", "req-abc-123");
	assert.equal(res.status, 200);
	assert.equal(res.headers["x-request-id"], "req-abc-123");

	const second = await request(app).get("/health");
	assert.match(
		second.headers["x-request-id"],
		/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
	);

	const completions = entries().filter(
		(entry) => entry.msg === "request completed"
	);
	assert.equal(completions.length, 2);
	const first = completions[0];
	assert.equal(first.requestId, "req-abc-123");
	assert.equal(first.method, "GET");
	assert.equal(first.route, "/health");
	assert.equal(first.status, 200);
	assert.equal(typeof first.durationMs, "number");
});

test("logBodies redacts request and response bodies when enabled", async () => {
	const { logger, raw, entries } = captureLogger();
	const existingUser = {
		_id: "user-id",
		user: [
			{
				user_id: 1,
				email: "user@example.com",
				apiKey: "old-key",
				apiSecretKey: "old-secret",
			},
		],
		save: async () => {},
	};
	const UserDetails = {
		findOne: async () => existingUser,
		updateOne: async () => ({ matchedCount: 1 }),
	};
	const app = createApp({
		config: { ...baseConfig, logBodies: true },
		UserDetails,
		logger,
	});
	const res = await request(app).put("/api/updateKeys").send({
		email: "user@example.com",
		apiKey: "sentinel-api-key",
		apiSecretKey: "sentinel-api-secret",
	});
	assert.equal(res.status, 200);

	const output = raw();
	assert.ok(output.includes("[REDACTED]"));
	for (const sentinel of ["sentinel-api-key", "sentinel-api-secret"]) {
		assert.equal(output.includes(sentinel), false, `leaked ${sentinel}`);
	}
	const completion = entries().find(
		(entry) => entry.msg === "request completed"
	);
	assert.equal(completion.requestBody.apiKey, "[REDACTED]");
	assert.equal(completion.requestBody.apiSecretKey, "[REDACTED]");
	assert.equal(completion.requestBody.email, "user@example.com");
});

test("request and response bodies are not logged by default", async () => {
	const { logger, raw, entries } = captureLogger();
	const existingUser = {
		_id: "user-id",
		user: [
			{
				user_id: 1,
				email: "user@example.com",
				apiKey: "old-key",
				apiSecretKey: "old-secret",
			},
		],
		save: async () => {},
	};
	const UserDetails = {
		findOne: async () => existingUser,
		updateOne: async () => ({ matchedCount: 1 }),
	};
	const app = createApp({
		config: { ...baseConfig, logBodies: false },
		UserDetails,
		logger,
	});
	const res = await request(app).put("/api/updateKeys").send({
		email: "user@example.com",
		apiKey: "sentinel-key-default",
		apiSecretKey: "sentinel-secret-default",
	});
	assert.equal(res.status, 200);
	const output = raw();
	assert.equal(output.includes("sentinel-key-default"), false);
	assert.equal(output.includes("sentinel-secret-default"), false);
	const completion = entries().find(
		(entry) => entry.msg === "request completed"
	);
	assert.equal("requestBody" in completion, false);
	assert.equal("responseBody" in completion, false);
});

test("GET /metrics exposes low-cardinality Prometheus text without PII", async () => {
	const UserDetails = { findOne: async () => null };
	const app = createApp({ config: baseConfig, UserDetails });
	await request(app).get("/health");
	await request(app).get("/ready");
	await request(app).get("/api/keys/secret-sentinel@example.com");
	const res = await request(app).get("/metrics");
	assert.equal(res.status, 200);
	assert.match(res.headers["content-type"], /text\/plain/);
	const text = res.text;
	assert.ok(
		text.includes(
			'tensorforce_http_requests_total{method="GET",route="/health",status="200"} 1'
		)
	);
	assert.ok(
		text.includes(
			'tensorforce_http_requests_total{method="GET",route="/ready",status="503"} 1'
		)
	);
	assert.ok(text.includes('route="/api/keys/:email"'));
	assert.equal(text.includes("secret-sentinel@example.com"), false);
	assert.equal(text.includes("secret-sentinel"), false);
});

test("GET /ready returns 200 only when both configured DBs are ready", async () => {
	const none = createApp({ config: baseConfig });
	const noneRes = await request(none).get("/ready");
	assert.equal(noneRes.status, 503);
	assert.deepEqual(noneRes.body, { error: "Not ready" });

	const noDb = createApp({
		config: baseConfig,
		UserDetails: {},
		ModelDetails: {},
	});
	const noDbRes = await request(noDb).get("/ready");
	assert.equal(noDbRes.status, 503);
	assert.deepEqual(noDbRes.body, { error: "Not ready" });

	const partiallyReady = createApp({
		config: baseConfig,
		UserDetails: { db: { readyState: 1 } },
		ModelDetails: { db: { readyState: 2 } },
	});
	const partialRes = await request(partiallyReady).get("/ready");
	assert.equal(partialRes.status, 503);
	assert.deepEqual(partialRes.body, { error: "Not ready" });

	const ready = createApp({
		config: baseConfig,
		UserDetails: { db: { readyState: 1 } },
		ModelDetails: { db: { readyState: 1 } },
	});
	const readyRes = await request(ready).get("/ready");
	assert.equal(readyRes.status, 200);
	assert.deepEqual(readyRes.body, {
		status: "ready",
		databases: { customers: true, models: true },
	});
});

test("malformed JSON returns 400 and does not leak body sentinels in logs", async () => {
	const { logger, raw } = captureLogger();
	const app = createApp({ config: baseConfig, logger });
	const res = await request(app)
		.post("/api/updateKeys")
		.set("Content-Type", "application/json")
		.send('{"apiKey":"sentinel-bad-json"');
	assert.equal(res.status, 400);
	assert.deepEqual(res.body, { error: "Invalid JSON" });
	assert.equal(raw().includes("sentinel-bad-json"), false);
});

test("oversized payload returns 413 with the configured body limit", async () => {
	const app = createApp({
		config: { ...baseConfig, bodyLimit: "1kb" },
	});
	const res = await request(app)
		.post("/api/updateKeys")
		.send({ email: "a@b.com", apiKey: "x".repeat(5000) });
	assert.equal(res.status, 413);
	assert.deepEqual(res.body, { error: "Payload Too Large" });
});

test("GET /health keeps its existing response shape", async () => {
	const app = createApp({ config: baseConfig });
	const res = await request(app).get("/health");
	assert.equal(res.status, 200);
	assert.equal(res.body.status, "ok");
	assert.equal(typeof res.body.uptime, "number");
	assert.deepEqual(res.body.databases, { customers: false, models: false });
});

test("route errors are logged as sanitized errors with request id", async () => {
	const { logger, raw, entries } = captureLogger();
	const error = new Error("database exploded");
	error.apiKey = "sentinel-error-api-key";
	error.config = { headers: { authorization: "Bearer sentinel-error-token" } };
	const ModelDetails = {
		find: async () => {
			throw error;
		},
	};
	const app = createApp({ config: baseConfig, ModelDetails, logger });
	const res = await request(app)
		.get("/api/fetchModelDetails")
		.set("X-Request-Id", "req-error-1");
	assert.equal(res.status, 500);
	assert.deepEqual(res.body, { error: "Internal server error" });
	assert.equal(res.headers["x-request-id"], "req-error-1");
	const output = raw();
	assert.equal(output.includes("sentinel-error-api-key"), false);
	assert.equal(output.includes("sentinel-error-token"), false);
	assert.ok(output.includes("database exploded"));
	const errorEntry = entries().find(
		(entry) => entry.msg === "Error fetching ModelDetails"
	);
	assert.equal(errorEntry.requestId, "req-error-1");
	assert.equal(errorEntry.error.name, "Error");
});

test("news upstream failure logs sanitized error and returns 500", async () => {
	const { logger, raw } = captureLogger();
	const error = new Error("upstream down");
	error.secret = "sentinel-news-secret";
	const fetchImpl = async () => {
		throw error;
	};
	const app = createApp({
		config: { ...baseConfig, apcaKeyId: "key", apcaSecretKey: "secret" },
		fetchImpl,
		logger,
	});
	const res = await request(app).get("/news");
	assert.equal(res.status, 500);
	assert.deepEqual(res.body, { error: "Server error" });
	assert.equal(raw().includes("sentinel-news-secret"), false);
});

test("injected metrics collector records requests for the app", async () => {
	const metrics = createMetrics();
	const app = createApp({ config: baseConfig, metrics });
	await request(app).get("/health");
	const snapshot = metrics.snapshot();
	assert.equal(snapshot.requestsTotal, 1);
	assert.equal(snapshot.requests[0].route, "/health");
});
