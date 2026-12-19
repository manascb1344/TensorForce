import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { sendError } from "../error-response.js";
import { encryptSecret, parseEncryptionKey } from "../crypto.js";
import {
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

const assertErrorEnvelope = (res, status, message) => {
	assert.equal(res.status, status);
	assert.deepEqual(res.body, { error: message });
	assert.equal(typeof res.body.error, "string");
	assert.deepEqual(Object.keys(res.body), ["error"]);
};

test("sendError writes the canonical error envelope", () => {
	let captured;
	const res = {
		status(code) {
			captured = { code };
			return {
				json(body) {
					captured.body = body;
					return captured;
				},
			};
		},
	};
	const result = sendError(res, 418, "Teapot");
	assert.deepEqual(captured, { code: 418, body: { error: "Teapot" } });
	assert.equal(result, captured);
});

test("framework-level errors use only the error envelope", async () => {
	const baseConfig = {
		corsOrigins: [],
		logLevel: "silent",
		metricsEnabled: false,
		apiKeyEncryptionKey: "",
	};
	const app = createApp({ config: baseConfig });

	const notFound = await request(app).get("/missing");
	assertErrorEnvelope(notFound, 404, "Not Found");

	const invalidJson = await request(app)
		.post("/api/updateKeys")
		.set("Content-Type", "application/json")
		.send('{"apiKey":');
	assertErrorEnvelope(invalidJson, 400, "Invalid JSON");

	const tooLargeApp = createApp({
		config: { ...baseConfig, bodyLimit: "1kb" },
	});
	const tooLarge = await request(tooLargeApp)
		.post("/api/updateKeys")
		.send({ email: "a@b.com", apiKey: "x".repeat(5000) });
	assertErrorEnvelope(tooLarge, 413, "Payload Too Large");

	const dbUnavailable = await request(app).get("/api/fetchModelDetails");
	assertErrorEnvelope(dbUnavailable, 503, "Models database is not configured");

	const ready = await request(app).get("/ready");
	assertErrorEnvelope(ready, 503, "Not ready");
});

test("route and auth errors use only the error envelope", async () => {
	const key = parseEncryptionKey(TEST_ENCRYPTION_KEY);
	const user = {
		_id: "user-a",
		user: [
			{
				user_id: 1,
				email: "a@example.com",
				auth0Sub: "auth0|user-a",
				apiKey: encryptSecret("key-a", {
					key,
					keyId: "v1",
					aad: "user:1:apiKey",
				}),
				apiSecretKey: encryptSecret("secret-a", {
					key,
					keyId: "v1",
					aad: "user:1:apiSecretKey",
				}),
			},
		],
	};
	const { UserDetails } = createFakeStores({
		users: [user],
		models: [{ model_id: 1, model_name: "Model One", price: 10, buyers: [] }],
	});
	const appConfig = makeAuthConfig(fixture, {
		logLevel: "silent",
		metricsEnabled: false,
	});
	const app = createApp({ config: appConfig, UserDetails });

	const missingAuth = await request(app).get("/api/keys/a@example.com");
	assertErrorEnvelope(missingAuth, 401, "Unauthorized");

	const dashboardMissingAuth = await request(app)
		.post("/api/dashboard")
		.send({});
	assertErrorEnvelope(dashboardMissingAuth, 401, "Unauthorized");

	const dashboardMismatch = await request(app)
		.post("/api/dashboard")
		.set("Authorization", `Bearer ${fixture.token()}`)
		.send({ email: "b@example.com" });
	assertErrorEnvelope(dashboardMismatch, 403, "Email mismatch");
	const mismatch = await request(app)
		.post("/api/createUser")
		.set(
			"Authorization",
			`Bearer ${fixture.token({ sub: "auth0|new", email: "a@example.com" })}`
		)
		.send({ email: "b@example.com" });
	assertErrorEnvelope(mismatch, 403, "Email mismatch");

	const duplicate = await request(app)
		.post("/api/createUser")
		.set("Authorization", `Bearer ${fixture.token()}`)
		.send({ email: "a@example.com" });
	assertErrorEnvelope(duplicate, 409, "User already exists");

	const missingEmail = await request(app)
		.post("/api/createUser")
		.set(
			"Authorization",
			`Bearer ${fixture.token({ sub: "auth0|no-email", email: undefined })}`
		)
		.send({});
	assertErrorEnvelope(missingEmail, 400, "Email claim required");

	const forbidden = await request(app)
		.get("/api/keys/b@example.com")
		.set("Authorization", `Bearer ${fixture.token()}`);
	assertErrorEnvelope(forbidden, 403, "Forbidden");

	const upstreamApp = createApp({
		config: appConfig,
		UserDetails,
		alpacaFactory: () => ({
			getAccount: async () => {
				throw new Error("upstream down");
			},
		}),
	});
	const upstreamFailure = await request(upstreamApp)
		.get("/fetchAlpacaData")
		.set("Authorization", `Bearer ${fixture.token()}`);
	assertErrorEnvelope(upstreamFailure, 502, "Alpaca request failed");

	const legacyApp = createApp({
		config: {
			corsOrigins: [],
			logLevel: "silent",
			metricsEnabled: false,
			alpacaKeyId: "",
			alpacaSecretKey: "",
		},
	});
	const missingAlpaca = await request(legacyApp).get("/fetchAlpacaData");
	assertErrorEnvelope(
		missingAlpaca,
		503,
		"Alpaca credentials are not configured"
	);
});

test("unhandled route errors use only the error envelope", async () => {
	const app = createApp({
		config: { corsOrigins: [], logLevel: "silent", metricsEnabled: false },
		ModelDetails: {
			find: async () => {
				throw new Error("boom");
			},
		},
	});
	const res = await request(app).get("/api/fetchModelDetails");
	assertErrorEnvelope(res, 500, "Internal server error");
});
