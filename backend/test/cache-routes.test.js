import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { createCache } from "../src/utils/cache.js";

const baseConfig = {
	corsOrigins: [],
	alpacaKeyId: "",
	alpacaSecretKey: "",
	apcaKeyId: "",
	apcaSecretKey: "",
	logLevel: "silent",
	logBodies: false,
	metricsEnabled: true,
	cacheTtlMs: 30000,
	cacheMaxEntries: 200,
	newsCacheTtlMs: 60000,
	bodyLimit: "100kb",
};

const newsConfig = {
	...baseConfig,
	apcaKeyId: "data-key",
	apcaSecretKey: "data-secret",
};

const makeModelDocs = (findCallsRef) => ({
	find: async (...args) => {
		findCallsRef.calls += 1;
		findCallsRef.args.push(args);
		return [
			{
				toObject: () => ({
					model_id: 1,
					model_name: "demo",
					buyers: [{ apiKey: "key", apiSecretKey: "secret" }],
				}),
			},
		];
	},
});

const waitFor = async (predicate, timeoutMs = 500) => {
	const started = Date.now();
	while (!predicate()) {
		if (Date.now() - started > timeoutMs) {
			throw new Error("Timed out waiting for condition");
		}
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
};

test("GET /api/fetchModelDetails caches the stripped model list", async () => {
	const ref = { calls: 0, args: [] };
	const ModelDetails = makeModelDocs(ref);
	const app = createApp({ config: baseConfig, ModelDetails });

	const first = await request(app).get("/api/fetchModelDetails");
	const second = await request(app).get("/api/fetchModelDetails");
	assert.equal(first.status, 200);
	assert.equal(second.status, 200);
	assert.equal(ref.calls, 1);
	assert.deepEqual(first.body, second.body);
	assert.equal(first.body.success, true);
	assert.equal(first.body.modeldetails[0].model_name, "demo");
	assert.equal(first.body.modeldetails[0].buyers, undefined);
	assert.equal(first.headers["x-cache"], "MISS");
	assert.equal(second.headers["x-cache"], "HIT");
	assert.deepEqual(ref.args[0], [{}, { buyers: 0 }]);
});

test("successful POST /api/models/add invalidates the model list cache", async () => {
	const ref = { calls: 0, args: [] };
	let shouldFail = false;
	let saveCalls = 0;
	function ModelDetails(doc) {
		this.doc = doc;
		this.save = async () => {
			saveCalls += 1;
			if (shouldFail) throw new Error("save failed");
		};
	}
	ModelDetails.find = makeModelDocs(ref).find;
	ModelDetails.countDocuments = async () => 0;
	ModelDetails.findOne = () => ({
		sort: () => ({
			lean: async () => ({ model_id: 4 }),
		}),
	});

	const app = createApp({ config: baseConfig, ModelDetails });
	await request(app).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 1);

	shouldFail = true;
	const failed = await request(app)
		.post("/api/models/add")
		.send({ model_name: "bad", price: 10 });
	assert.equal(failed.status, 500);
	await request(app).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 1);

	shouldFail = false;
	const added = await request(app)
		.post("/api/models/add")
		.send({ model_name: "good", price: 10 });
	assert.equal(added.status, 201);
	assert.equal(saveCalls, 2);
	await request(app).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 2);
});

test("GET /news caches successful responses and single-flights upstream calls", async () => {
	let fetchCalls = 0;
	let release;
	const gate = new Promise((resolve) => {
		release = resolve;
	});
	const fetchImpl = async () => {
		fetchCalls += 1;
		await gate;
		return {
			ok: true,
			json: async () => ({ news: [{ id: 1, headline: "hello" }] }),
		};
	};
	const app = createApp({ config: newsConfig, fetchImpl });

	const first = Promise.resolve(request(app).get("/news"));
	await waitFor(() => fetchCalls === 1);
	const second = Promise.resolve(request(app).get("/news"));
	await new Promise((resolve) => setTimeout(resolve, 20));
	release();
	const [r1, r2] = await Promise.all([first, second]);
	assert.equal(fetchCalls, 1);
	assert.equal(r1.status, 200);
	assert.equal(r2.status, 200);
	assert.deepEqual(r1.body, { news: [{ id: 1, headline: "hello" }] });
	assert.deepEqual(r2.body, r1.body);

	const third = await request(app).get("/news");
	assert.equal(third.status, 200);
	assert.equal(third.headers["x-cache"], "HIT");
	assert.equal(fetchCalls, 1);
});

test("failed upstream news responses are not cached", async () => {
	let fetchCalls = 0;
	let mode = "reject";
	const fetchImpl = async () => {
		fetchCalls += 1;
		if (mode === "reject") throw new Error("upstream down");
		if (mode === "non-ok") return { ok: false, status: 502, json: async () => ({}) };
		return { ok: true, json: async () => ({ news: [{ id: 2 }] }) };
	};
	const app = createApp({ config: newsConfig, fetchImpl });

	const first = await request(app).get("/news");
	assert.equal(first.status, 500);
	assert.deepEqual(first.body, { message: "Server error" });

	mode = "non-ok";
	const second = await request(app).get("/news");
	assert.equal(second.status, 502);
	assert.deepEqual(second.body, { message: "Upstream news request failed" });

	mode = "ok";
	const third = await request(app).get("/news");
	assert.equal(third.status, 200);
	assert.deepEqual(third.body, { news: [{ id: 2 }] });
	assert.equal(fetchCalls, 3);
});

test("cacheTtlMs <= 0 disables model and news caching", async () => {
	const ref = { calls: 0, args: [] };
	const ModelDetails = makeModelDocs(ref);
	let fetchCalls = 0;
	const fetchImpl = async () => {
		fetchCalls += 1;
		return { ok: true, json: async () => ({ news: [] }) };
	};
	const app = createApp({
		config: { ...newsConfig, cacheTtlMs: 0 },
		ModelDetails,
		fetchImpl,
	});

	await request(app).get("/api/fetchModelDetails");
	await request(app).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 2);
	await request(app).get("/news");
	await request(app).get("/news");
	assert.equal(fetchCalls, 2);
});

test("separate createApp instances have isolated caches", async () => {
	const ref = { calls: 0, args: [] };
	const ModelDetails = makeModelDocs(ref);
	const appOne = createApp({ config: baseConfig, ModelDetails });
	const appTwo = createApp({ config: baseConfig, ModelDetails });
	await request(appOne).get("/api/fetchModelDetails");
	await request(appOne).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 1);
	await request(appTwo).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 2);
});

test("an injected cache dependency is used by the app", async () => {
	const ref = { calls: 0, args: [] };
	const ModelDetails = makeModelDocs(ref);
	const cache = createCache({ ttlMs: 30000 });
	const appOne = createApp({ config: baseConfig, ModelDetails, cache });
	const appTwo = createApp({ config: baseConfig, ModelDetails, cache });
	await request(appOne).get("/api/fetchModelDetails");
	await request(appTwo).get("/api/fetchModelDetails");
	assert.equal(ref.calls, 1);
});

test("GET /api/keys/:email is never cached", async () => {
	let findCalls = 0;
	const UserDetails = {
		findOne: async () => {
			findCalls += 1;
			return null;
		},
	};
	const app = createApp({ config: baseConfig, UserDetails });
	const first = await request(app).get("/api/keys/a@b.com");
	const second = await request(app).get("/api/keys/a@b.com");
	assert.equal(first.status, 404);
	assert.equal(second.status, 404);
	assert.equal(findCalls, 2);
});
