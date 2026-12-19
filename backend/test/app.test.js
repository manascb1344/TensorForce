import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";

const baseConfig = {
	corsOrigins: [],
	alpacaKeyId: "",
	alpacaSecretKey: "",
	apcaKeyId: "",
	apcaSecretKey: "",
};

test("GET /health reports status and database availability", async () => {
	const app = createApp({ config: baseConfig });
	const res = await request(app).get("/health");
	assert.equal(res.status, 200);
	assert.equal(res.body.status, "ok");
	assert.deepEqual(res.body.databases, { customers: false, models: false });
});

test("unknown routes return JSON 404", async () => {
	const app = createApp({ config: baseConfig });
	const res = await request(app).get("/not-a-route");
	assert.equal(res.status, 404);
	assert.deepEqual(res.body, { error: "Not Found" });
});

test("POST /api/models/add validates required fields", async () => {
	const ModelDetails = { countDocuments: async () => 0 };
	const app = createApp({ config: baseConfig, ModelDetails });
	const res = await request(app).post("/api/models/add").send({});
	assert.equal(res.status, 400);
	assert.deepEqual(res.body, { error: "Missing required fields." });
});

test("POST /api/models/buyers/add/:model_id validates keys", async () => {
	const ModelDetails = { findOne: async () => null };
	const app = createApp({ config: baseConfig, ModelDetails });
	const res = await request(app).post("/api/models/buyers/add/1").send({});
	assert.equal(res.status, 400);
	assert.deepEqual(res.body, { error: "Missing required fields." });
});

test("PUT /api/updateKeys validates required fields", async () => {
	const UserDetails = { findOne: async () => null };
	const app = createApp({ config: baseConfig, UserDetails });
	const res = await request(app).put("/api/updateKeys").send({});
	assert.equal(res.status, 400);
	assert.deepEqual(res.body, { error: "Missing required fields" });
});

test("GET /api/fetchModelDetails omits buyer secrets", async () => {
	const ModelDetails = {
		find: async () => [
			{
				toObject: () => ({
					model_id: 1,
					model_name: "demo",
					buyers: [{ apiKey: "key", apiSecretKey: "secret" }],
				}),
			},
		],
	};
	const app = createApp({ config: baseConfig, ModelDetails });
	const res = await request(app).get("/api/fetchModelDetails");
	assert.equal(res.status, 200);
	assert.equal(res.body.modeldetails[0].model_name, "demo");
	assert.equal(res.body.modeldetails[0].buyers, undefined);
});

test("GET /api/models/buyers/:model_id returns safe ownership markers", async () => {
	const ModelDetails = {
		findOne: async () => ({
			buyers: [{ apiKey: "key", apiSecretKey: "secret" }],
		}),
	};
	const app = createApp({ config: baseConfig, ModelDetails });
	const res = await request(app).get("/api/models/buyers/1");
	assert.equal(res.status, 200);
	assert.deepEqual(res.body, [{ owned: true }]);
	const serialized = JSON.stringify(res.body);
	assert.equal(serialized.includes('"apiKey"'), false);
	assert.equal(serialized.includes('"apiSecretKey"'), false);
	assert.equal(serialized.includes("secret"), false);
});

test("GET /api/keys/:email returns 404 when missing and booleans when found", async () => {
	const UserDetailsMissing = { findOne: async () => null };
	const appMissing = createApp({ config: baseConfig, UserDetails: UserDetailsMissing });
	const resMissing = await request(appMissing).get("/api/keys/a@b.com");
	assert.equal(resMissing.status, 404);
	assert.deepEqual(resMissing.body, { error: "User not found" });

	const UserDetails = {
		findOne: async () => ({
			user: [{ apiKey: "key", apiSecretKey: "secret" }],
		}),
	};
	const app = createApp({ config: baseConfig, UserDetails });
	const res = await request(app).get("/api/keys/a@b.com");
	assert.equal(res.status, 200);
	assert.equal(res.headers["cache-control"], "no-store");
	assert.deepEqual(res.body, {
		success: true,
		hasApiKey: true,
		hasApiSecretKey: true,
	});
	assert.deepEqual(Object.keys(res.body).sort(), [
		"hasApiKey",
		"hasApiSecretKey",
		"success",
	]);
	const serialized = JSON.stringify(res.body);
	assert.equal(serialized.includes('"apiKey"'), false);
	assert.equal(serialized.includes('"apiSecretKey"'), false);
	assert.equal(serialized.includes('"key"'), false);
	assert.equal(serialized.includes('"secret"'), false);
});

test("GET /api/keys/:email reports partial key presence as booleans", async () => {
	const UserDetails = {
		findOne: async () => ({
			user: [{ apiKey: "only-key" }],
		}),
	};
	const app = createApp({ config: baseConfig, UserDetails });
	const res = await request(app).get("/api/keys/a@b.com");
	assert.equal(res.status, 200);
	assert.deepEqual(res.body, {
		success: true,
		hasApiKey: true,
		hasApiSecretKey: false,
	});
});
