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
				apiKey: enc("key-c", "user:3:apiKey"),
				apiSecretKey: enc("secret-c", "user:3:apiSecretKey"),
				apiKeyFingerprint: secretFingerprint("key-c", encryptionKey),
			},
		],
	},
];

const buildModel = () => ({
	model_id: 1,
	model_name: "Sentiment Model",
	buyers: [
		{
			userId: 1,
			email: "a@example.com",
			apiKeyFingerprint: secretFingerprint("key-a", encryptionKey),
		},
		{ email: "B@EXAMPLE.COM" },
		{ apiKeyFingerprint: secretFingerprint("key-c", encryptionKey) },
		{
			apiKey: enc("key-c", "buyer:1:apiKey"),
		},
		{ email: "missing@example.com" },
	],
});

const makeApp = ({
	mlServiceToken = "ml-service-token",
	users = buildUsers(),
	models = [buildModel()],
	logBodies = false,
	logger,
} = {}) => {
	const stores = createFakeStores({ users, models });
	const app = createApp({
		config: makeAuthConfig(fixture, {
			mlServiceToken,
			logBodies,
		}),
		...stores,
		logger,
	});
	return { app, stores };
};

test("buyer credential resolver requires the configured service token", async () => {
	const { app } = makeApp();
	const missing = await request(app).get(
		"/api/internal/buyer-credentials/1"
	);
	assert.equal(missing.status, 401);
	assert.deepEqual(missing.body, { error: "Unauthorized" });

	const wrong = await request(app)
		.get("/api/internal/buyer-credentials/1")
		.set("X-ML-Service-Token", "wrong-token");
	assert.equal(wrong.status, 401);
	assert.deepEqual(wrong.body, { error: "Unauthorized" });

	const disabled = makeApp({ mlServiceToken: "" });
	const disabledRes = await request(disabled.app)
		.get("/api/internal/buyer-credentials/1")
		.set("X-ML-Service-Token", "ml-service-token");
	assert.equal(disabledRes.status, 401);

	const userToken = fixture.token({ sub: "auth0|a", email: "a@example.com" });
	const bearerAttempt = await request(app)
		.get("/api/internal/buyer-credentials/1")
		.set("Authorization", `Bearer ${userToken}`);
	assert.equal(bearerAttempt.status, 401);
});

test("buyer credential resolver validates the model and resolves keys without logging them", async () => {
	const { logger, raw } = createCaptureLogger();
	const { app } = makeApp({ logBodies: true, logger });
	const headers = ["X-ML-Service-Token", "ml-service-token"];

	const invalid = await request(app)
		.get("/api/internal/buyer-credentials/nope")
		.set(...headers);
	assert.equal(invalid.status, 400);

	const missing = await request(app)
		.get("/api/internal/buyer-credentials/999")
		.set(...headers);
	assert.equal(missing.status, 404);
	assert.deepEqual(missing.body, { error: "Model not found" });

	const res = await request(app)
		.get("/api/internal/buyer-credentials/1")
		.set(...headers);
	assert.equal(res.status, 200);
	assert.equal(res.headers["cache-control"], "no-store");
	assert.equal(res.body.modelId, 1);
	assert.equal(res.body.buyers.length, 4);
	assert.deepEqual(
		res.body.buyers.map((buyer) => buyer.index),
		[0, 1, 2, 3]
	);
	assert.equal(res.body.buyers[0].userId, 1);
	assert.equal(res.body.buyers[0].apiKey, "key-a");
	assert.equal(res.body.buyers[0].apiSecretKey, "secret-a");
	assert.equal(res.body.buyers[1].userId, 2);
	assert.equal(res.body.buyers[1].apiKey, "key-b");
	assert.equal(res.body.buyers[2].userId, 3);
	assert.equal(res.body.buyers[2].apiKey, "key-c");
	assert.equal(res.body.buyers[3].userId, 3);
	assert.equal(res.body.buyers[3].apiKey, "key-c");
	assert.deepEqual(res.body.unresolved, [
		{ index: 4, reason: "Buyer keys could not be resolved" },
	]);

	const logged = raw();
	for (const secret of ["key-a", "secret-a", "key-b", "secret-b", "key-c", "secret-c"]) {
		assert.equal(logged.includes(secret), false, `log leaked ${secret}`);
	}
});

test("buyer credential resolver marks undecryptable buyer entries unresolved", async () => {
	const users = buildUsers();
	const models = [
		{
			model_id: 1,
			buyers: [{ userId: 1 }],
		},
	];
	users[0].user[0].apiKey = "tfk:v1:v1:bad:payload:value";
	const { app } = makeApp({ users, models });
	const res = await request(app)
		.get("/api/internal/buyer-credentials/1")
		.set("X-ML-Service-Token", "ml-service-token");
	assert.equal(res.status, 200);
	assert.deepEqual(res.body.buyers, []);
	assert.deepEqual(res.body.unresolved, [
		{ index: 0, reason: "Buyer keys could not be decrypted" },
	]);
});

test("authenticated buyer add stores the stable user id", async () => {
	const stores = createFakeStores({
		users: buildUsers(),
		models: [{ model_id: 1, model_name: "Model", buyers: [] }],
	});
	const app = createApp({
		config: makeAuthConfig(fixture, {}),
		...stores,
	});
	const token = fixture.token({ sub: "auth0|a", email: "a@example.com" });
	const res = await request(app)
		.post("/api/models/buyers/add/1")
		.set("Authorization", `Bearer ${token}`)
		.send({});
	assert.equal(res.status, 200);
	const buyer = stores.state.models[0].buyers[0];
	assert.equal(buyer.userId, 1);
	assert.equal(buyer.email, "a@example.com");
	assert.equal(buyer.apiKey, undefined);
	assert.equal(buyer.apiSecretKey, undefined);
});
