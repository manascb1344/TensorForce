import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import {
	encryptSecret,
	decryptSecret,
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

const userDoc = ({
	_id,
	user_id,
	email,
	auth0Sub,
	apiKey,
	apiSecretKey,
}) => {
	const entry = { user_id, username: `user${user_id}`, email, auth0Sub };
	if (apiKey) {
		entry.apiKey = enc(apiKey, `user:${user_id}:apiKey`);
		entry.apiSecretKey = enc(apiSecretKey, `user:${user_id}:apiSecretKey`);
		entry.apiKeyFingerprint = secretFingerprint(apiKey, encryptionKey);
	}
	return { _id, user: [entry] };
};

const baseUsers = () => [
	userDoc({
		_id: "user-a",
		user_id: 1,
		email: "a@example.com",
		auth0Sub: "auth0|a",
		apiKey: "key-a",
		apiSecretKey: "secret-a",
	}),
	userDoc({
		_id: "user-b",
		user_id: 2,
		email: "b@example.com",
		auth0Sub: "auth0|b",
		apiKey: "key-b",
		apiSecretKey: "secret-b",
	}),
	userDoc({
		_id: "user-c",
		user_id: 3,
		email: "c@example.com",
		auth0Sub: "auth0|c",
	}),
];

const baseModels = () => [
	{ model_id: 1, model_name: "Model One", price: 10, buyers: [] },
	{ model_id: 2, model_name: "Model Two", price: 20, buyers: [] },
];

const setup = ({ users = baseUsers(), models = baseModels() } = {}) =>
	createFakeStores({ users, models });

const tokenFor = (sub, email, overrides = {}) =>
	fixture.token({ sub, email, ...overrides });

const tokenA = () => tokenFor("auth0|a", "a@example.com");
const tokenB = () => tokenFor("auth0|b", "b@example.com");
const tokenC = () => tokenFor("auth0|c", "c@example.com");

const makeApp = (stores, configOverrides = {}, extras = {}) =>
	createApp({
		config: makeAuthConfig(fixture, configOverrides),
		...stores,
		...extras,
	});

const bearer = (token) => ["Authorization", `Bearer ${token}`];

test("GET /api/keys/:email enforces owner, unverified, mismatch, missing and no-store", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const anonymous = await request(app).get("/api/keys/a@example.com");
	assert.equal(anonymous.status, 401);
	assert.deepEqual(anonymous.body, { error: "Unauthorized" });

	const crossUser = await request(app)
		.get("/api/keys/a@example.com")
		.set(...bearer(tokenB()));
	assert.equal(crossUser.status, 403);
	assert.deepEqual(crossUser.body, { error: "Forbidden" });

	const unverified = await request(app)
		.get("/api/keys/a@example.com")
		.set(...bearer(tokenFor("auth0|a", "a@example.com", { email_verified: false })));
	assert.equal(unverified.status, 403);
	assert.deepEqual(unverified.body, { error: "Forbidden" });

	const missing = await request(app)
		.get("/api/keys/ghost@example.com")
		.set(...bearer(tokenFor("auth0|ghost", "ghost@example.com")));
	assert.equal(missing.status, 404);
	assert.deepEqual(missing.body, { error: "User not found" });

	const owner = await request(app)
		.get("/api/keys/a@example.com")
		.set(...bearer(tokenA()));
	assert.equal(owner.status, 200);
	assert.deepEqual(owner.body, {
		success: true,
		hasApiKey: true,
		hasApiSecretKey: true,
	});
	assert.equal(owner.headers["cache-control"], "no-store");
	assert.equal(JSON.stringify(owner.body).includes("key-b"), false);
	assert.equal(JSON.stringify(owner.body).includes("key-a"), false);
	assert.equal(JSON.stringify(owner.body).includes("secret-a"), false);
	assert.match(stores.state.users[0].user[0].apiKey, /^tfk:v1:v1:/);
	assert.equal(JSON.stringify(stores.state).includes("secret-a"), false);

	const legacyApp = makeApp(setup(), { authRequired: false });
	const legacy = await request(legacyApp).get("/api/keys/a@example.com");
	assert.equal(legacy.status, 200);
	assert.deepEqual(legacy.body, {
		success: true,
		hasApiKey: true,
		hasApiSecretKey: true,
	});
	assert.equal(legacy.headers["cache-control"], "no-store");
});

test("PUT /api/updateKeys encrypts keys with user-field AAD and enforces ownership", async () => {
	const stores = setup();
	const { logger, raw } = createCaptureLogger();
	const app = makeApp(stores, { logBodies: true }, { logger });

	const mismatch = await request(app)
		.put("/api/updateKeys")
		.set(...bearer(tokenA()))
		.send({
			email: "b@example.com",
			apiKey: "forged-key",
			apiSecretKey: "forged-secret",
		});
	assert.equal(mismatch.status, 403);

	const unverified = await request(app)
		.put("/api/updateKeys")
		.set(...bearer(tokenFor("auth0|a", "a@example.com", { email_verified: false })))
		.send({
			email: "a@example.com",
			apiKey: "unverified-key",
			apiSecretKey: "unverified-secret",
		});
	assert.equal(unverified.status, 403);

	for (const body of [
		{ email: "a@example.com", apiKey: "", apiSecretKey: "secret" },
		{ email: "a@example.com", apiKey: "x".repeat(513), apiSecretKey: "secret" },
		{ email: "a@example.com", apiKey: "key" },
	]) {
		const invalid = await request(app)
			.put("/api/updateKeys")
			.set(...bearer(tokenA()))
			.send(body);
		assert.equal(invalid.status, 400);
	}

	const owner = await request(app)
		.put("/api/updateKeys")
		.set(...bearer(tokenA()))
		.send({
			email: "a@example.com",
			apiKey: "new-key-A",
			apiSecretKey: "new-secret-A",
		});
	assert.equal(owner.status, 200);
	assert.deepEqual(owner.body, {
		message: "API Key and Secret Key updated successfully",
	});
	const stored = stores.state.users[0].user[0];
	assert.match(stored.apiKey, /^tfk:v1:v1:/);
	assert.match(stored.apiSecretKey, /^tfk:v1:v1:/);
	assert.equal(stored.apiKeyFingerprint, secretFingerprint("new-key-A", encryptionKey));
	assert.equal(JSON.stringify(stores.state).includes("new-key-A"), false);
	assert.equal(JSON.stringify(stores.state).includes("new-secret-A"), false);
	assert.equal(raw().includes("new-key-A"), false);
	assert.equal(raw().includes("new-secret-A"), false);
	assert.equal(raw().includes("forged-secret"), false);

	const decryptedKey = decryptSecret(stored.apiKey, {
		key: encryptionKey,
		aad: "user:1:apiKey",
	});
	assert.equal(decryptedKey, "new-key-A");

	const noKeyApp = makeApp(setup(), { apiKeyEncryptionKey: "" });
	const noKey = await request(noKeyApp)
		.put("/api/updateKeys")
		.set(...bearer(tokenA()))
		.send({
			email: "a@example.com",
			apiKey: "key",
			apiSecretKey: "secret",
		});
	assert.equal(noKey.status, 503);

	const legacyStores = setup();
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacy = await request(legacyApp).put("/api/updateKeys").send({
		email: "a@example.com",
		apiKey: "legacy-key",
		apiSecretKey: "legacy-secret",
	});
	assert.equal(legacy.status, 200);
	assert.match(legacyStores.state.users[0].user[0].apiKey, /^tfk:v1:v1:/);
	assert.equal(
		JSON.stringify(legacyStores.state).includes("legacy-secret"),
		false
	);
});

test("POST /api/authenticate in auth mode links verified email and rejects conflicts", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const existing = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(existing.status, 200);
	assert.deepEqual(existing.body, {
		success: true,
		message: "Authentication Successful",
	});
	assert.equal(stores.state.users.length, 3);

	const mismatch = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenA()))
		.send({ email: "b@example.com" });
	assert.equal(mismatch.status, 403);

	const created = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenFor("auth0|new-user", "New.User@Example.com")))
		.send({ username: "newuser" });
	assert.equal(created.status, 200);
	assert.deepEqual(created.body, {
		success: true,
		message: "Authentication Successful",
	});
	const createdDoc = stores.state.users.find((doc) =>
		doc.user.some((entry) => entry.auth0Sub === "auth0|new-user")
	);
	assert.equal(createdDoc.user[0].email, "new.user@example.com");
	assert.equal(createdDoc.user[0].apiKey, undefined);

	const noEmail = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenFor("auth0|missing-email", undefined)))
		.send({});
	assert.equal(noEmail.status, 400);
	assert.deepEqual(noEmail.body, { error: "Email claim required" });

	const unverified = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenFor("auth0|new-user", "new.user@example.com", { email_verified: false })))
		.send({});
	assert.equal(unverified.status, 403);

	const conflict = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenFor("auth0|different-sub", "a@example.com")))
		.send({});
	assert.equal(conflict.status, 409);
});

test("POST /api/authenticate keeps dev legacy behavior and encrypts new keys", async () => {
	const stores = setup();
	const app = makeApp(stores, { authRequired: false });

	const existing = await request(app)
		.post("/api/authenticate")
		.send({ email: "a@example.com" });
	assert.equal(existing.status, 200);

	const keyMatch = await request(app)
		.post("/api/authenticate")
		.send({
			email: "a@example.com",
			apiKey: "key-a",
			apiSecretKey: "secret-a",
		});
	assert.equal(keyMatch.status, 200);

	const keyMismatch = await request(app)
		.post("/api/authenticate")
		.send({
			email: "a@example.com",
			apiKey: "key-a",
			apiSecretKey: "wrong-secret",
		});
	assert.equal(keyMismatch.status, 401);
	assert.equal(stores.state.users.length, 3);

	const created = await request(app)
		.post("/api/authenticate")
		.send({
			email: "LegacyNew@Example.com",
			username: "legacy",
			apiKey: "legacy-key-new",
			apiSecretKey: "legacy-secret-new",
		});
	assert.equal(created.status, 200);
	const createdDoc = stores.state.users.find((doc) =>
		doc.user.some((entry) => entry.email === "legacynew@example.com")
	);
	assert.ok(createdDoc);
	const entry = createdDoc.user[0];
	assert.match(entry.apiKey, /^tfk:v1:v1:/);
	assert.match(entry.apiSecretKey, /^tfk:v1:v1:/);
	assert.match(entry.apiKeyFingerprint, /^[0-9a-f]{64}$/);
	assert.equal(JSON.stringify(stores.state).includes("legacy-secret-new"), false);

	const createdNoKeys = await request(app)
		.post("/api/authenticate")
		.send({ email: "nokeys@example.com" });
	assert.equal(createdNoKeys.status, 200);
	assert.equal(stores.state.users.length, 5);
});

test("POST /api/authenticate links a legacy user without auth0Sub via array-filtered update", async () => {
	const stores = setup({
		users: [
			{
				_id: "legacy-1",
				user: [{ user_id: 9, email: "legacy@example.com" }],
			},
		],
		models: [],
	});
	const app = makeApp(stores);
	const res = await request(app)
		.post("/api/authenticate")
		.set(...bearer(tokenFor("auth0|legacy-sub", "legacy@example.com")))
		.send({});
	assert.equal(res.status, 200);
	assert.equal(stores.state.users[0].user[0].auth0Sub, "auth0|legacy-sub");
});

test("POST /api/createUser requires auth, normalizes email and returns 409 on duplicates", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const anonymous = await request(app)
		.post("/api/createUser")
		.send({ email: "anon@example.com" });
	assert.equal(anonymous.status, 401);

	const token = tokenFor("auth0|creator", "Creator@Example.com");
	const created = await request(app)
		.post("/api/createUser")
		.set(...bearer(token))
		.send({ email: "Creator@Example.com" });
	assert.equal(created.status, 201);
	assert.ok(
		stores.state.users.some((doc) =>
			doc.user.some((entry) => entry.email === "creator@example.com")
		)
	);

	const duplicate = await request(app)
		.post("/api/createUser")
		.set(...bearer(token))
		.send({ email: "creator@example.com" });
	assert.equal(duplicate.status, 409);

	const duplicateExisting = await request(app)
		.post("/api/createUser")
		.set(...bearer(tokenA()))
		.send({ email: "a@example.com" });
	assert.equal(duplicateExisting.status, 409);

	const noEmailToken = tokenFor("auth0|creator-noemail", undefined);
	const noEmail = await request(app)
		.post("/api/createUser")
		.set(...bearer(noEmailToken))
		.send({ email: "victim@example.com" });
	assert.equal(noEmail.status, 400);
	assert.deepEqual(noEmail.body, { error: "Email claim required" });
	assert.equal(
		stores.state.users.some((doc) =>
			doc.user.some((entry) => entry.email === "victim@example.com")
		),
		false
	);

	const mismatch = await request(app)
		.post("/api/createUser")
		.set(...bearer(tokenFor("auth0|creator-mismatch", "match@example.com")))
		.send({ email: "different@example.com" });
	assert.equal(mismatch.status, 403);

	const legacyStores = setup();
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacy = await request(legacyApp)
		.post("/api/createUser")
		.send({ email: "Legacy@Example.com" });
	assert.equal(legacy.status, 201);
	assert.ok(
		legacyStores.state.users.some((doc) =>
			doc.user.some((entry) => entry.email === "legacy@example.com")
		)
	);
});

test("POST /api/add-transaction/:userId enforces ownership and allowlists fields", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const anonymous = await request(app)
		.post("/api/add-transaction/1")
		.send({ model_id: 1, amount: 10, transaction_type: "buy" });
	assert.equal(anonymous.status, 401);

	const owner = await request(app)
		.post("/api/add-transaction/1")
		.set(...bearer(tokenA()))
		.send({
			model_id: 2,
			amount: 12.5,
			transaction_type: "buy",
			transaction_date: "2026-01-02T00:00:00.000Z",
			isAdmin: true,
		});
	assert.equal(owner.status, 200);
	assert.deepEqual(stores.state.users[0].transactions, [
		{
			model_id: 2,
			amount: 12.5,
			transaction_type: "buy",
			transaction_date: "2026-01-02T00:00:00.000Z",
		},
	]);

	const otherUser = await request(app)
		.post("/api/add-transaction/2")
		.set(...bearer(tokenA()))
		.send({ model_id: 1, amount: 10, transaction_type: "buy" });
	assert.equal(otherUser.status, 403);

	const missingUser = await request(app)
		.post("/api/add-transaction/99")
		.set(...bearer(tokenFor("auth0|ghost", "ghost@example.com")))
		.send({ model_id: 1, amount: 10, transaction_type: "buy" });
	assert.equal(missingUser.status, 404);

	for (const body of [
		{ model_id: 0, amount: 10, transaction_type: "buy" },
		{ model_id: 1, amount: "10", transaction_type: "buy" },
		{ model_id: 1, amount: 10, transaction_type: "hold" },
		{
			model_id: 1,
			amount: 10,
			transaction_type: "buy",
			transaction_date: "not-a-date",
		},
	]) {
		const invalid = await request(app)
			.post("/api/add-transaction/1")
			.set(...bearer(tokenA()))
			.send(body);
		assert.equal(invalid.status, 400);
	}

	const invalidId = await request(app)
		.post("/api/add-transaction/not-an-id")
		.set(...bearer(tokenA()))
		.send({ model_id: 1, amount: 10, transaction_type: "buy" });
	assert.equal(invalidId.status, 400);

	const legacyStores = setup();
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacy = await request(legacyApp)
		.post("/api/add-transaction/1")
		.send({ model_id: 1, amount: 10, transaction_type: "buy" });
	assert.equal(legacy.status, 200);
	assert.deepEqual(legacyStores.state.users[0].transactions, [
		{ model_id: 1, amount: 10, transaction_type: "buy" },
	]);
});

test("POST /api/models/add requires auth and validates model name and price", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const anonymous = await request(app)
		.post("/api/models/add")
		.send({ model_name: "Anon", price: 5 });
	assert.equal(anonymous.status, 401);

	const created = await request(app)
		.post("/api/models/add")
		.set(...bearer(tokenA()))
		.send({ model_name: "Auth Model", price: 0 });
	assert.equal(created.status, 201);
	assert.equal(stores.state.models.length, 3);
	const added = stores.state.models.find((model) => model.model_name === "Auth Model");
	assert.ok(added);
	assert.equal(added.price, 0);

	for (const body of [
		{},
		{ model_name: "   ", price: 10 },
		{ model_name: "Bad Price", price: -1 },
		{ model_name: "String Price", price: "10" },
	]) {
		const invalid = await request(app)
			.post("/api/models/add")
			.set(...bearer(tokenA()))
			.send(body);
		assert.equal(invalid.status, 400);
	}

	const legacyStores = setup();
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacy = await request(legacyApp)
		.post("/api/models/add")
		.send({ model_name: "Legacy Model", price: 5 });
	assert.equal(legacy.status, 201);
});

test("POST /api/models/buyers/add/:model_id derives buyer metadata and rejects secrets", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const anonymous = await request(app)
		.post("/api/models/buyers/add/1")
		.send({});
	assert.equal(anonymous.status, 401);

	const credentialsRejected = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenB()))
		.send({ apiKey: "forged-key", apiSecretKey: "forged-secret" });
	assert.equal(credentialsRejected.status, 400);

	const missingKeys = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenC()))
		.send({});
	assert.equal(missingKeys.status, 409);

	const invalidModel = await request(app)
		.post("/api/models/buyers/add/not-a-number")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(invalidModel.status, 400);
	assert.deepEqual(invalidModel.body, { error: "Invalid model id." });

	const zeroModel = await request(app)
		.post("/api/models/buyers/add/0")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(zeroModel.status, 400);

	const missingModel = await request(app)
		.post("/api/models/buyers/add/999")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(missingModel.status, 404);
	assert.deepEqual(missingModel.body, { error: "Model not found." });

	const added = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(added.status, 200);
	const buyer = stores.state.models[0].buyers[0];
	assert.equal(buyer.userId, 1);
	assert.equal(buyer.email, "a@example.com");
	assert.equal(buyer.apiKeyFingerprint, secretFingerprint("key-a", encryptionKey));
	assert.ok(buyer.purchasedAt instanceof Date);
	assert.equal(buyer.apiKey, undefined);
	assert.equal(buyer.apiSecretKey, undefined);
	assert.equal(JSON.stringify(stores.state.models).includes("key-a"), false);

	const duplicate = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(duplicate.status, 409);
	assert.equal(stores.state.models[0].buyers.length, 1);

	const legacyStores = setup();
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacyMissingKeys = await request(legacyApp)
		.post("/api/models/buyers/add/1")
		.send({});
	assert.equal(legacyMissingKeys.status, 400);
	const legacy = await request(legacyApp)
		.post("/api/models/buyers/add/2")
		.send({ apiKey: "buyer-key", apiSecretKey: "buyer-secret" });
	assert.equal(legacy.status, 200);
	const legacyBuyer = legacyStores.state.models[1].buyers[0];
	assert.match(legacyBuyer.apiKey, /^tfk:v1:v1:/);
	assert.match(legacyBuyer.apiKeyFingerprint, /^[0-9a-f]{64}$/);
	assert.equal(legacyBuyer.apiSecretKey, undefined);
	assert.equal(JSON.stringify(legacyStores.state).includes("buyer-secret"), false);
});

test("GET /api/models/buyers/:model_id scopes credentials to the caller", async () => {
	const stores = setup();
	const app = makeApp(stores);

	const anonymous = await request(app).get("/api/models/buyers/1");
	assert.equal(anonymous.status, 401);

	const addA = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(addA.status, 200);
	const addB = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenB()))
		.send({});
	assert.equal(addB.status, 200);

	const forA = await request(app)
		.get("/api/models/buyers/1")
		.set(...bearer(tokenA()));
	assert.equal(forA.status, 200);
	assert.deepEqual(forA.body, [{ owned: true }]);
	assert.equal(forA.headers["cache-control"], "no-store");

	const forB = await request(app)
		.get("/api/models/buyers/1")
		.set(...bearer(tokenB()));
	assert.equal(forB.status, 200);
	assert.deepEqual(forB.body, [{ owned: true }]);

	const forC = await request(app)
		.get("/api/models/buyers/1")
		.set(...bearer(tokenC()));
	assert.equal(forC.status, 200);
	assert.deepEqual(forC.body, []);

	const missing = await request(app)
		.get("/api/models/buyers/999")
		.set(...bearer(tokenA()));
	assert.equal(missing.status, 404);
	assert.deepEqual(missing.body, { error: "Model not found" });

	const legacyStores = setup({
		models: [
			{
				model_id: 1,
				model_name: "Model One",
				price: 10,
				buyers: [{ apiKey: "legacy-key", apiSecretKey: "legacy-secret" }],
			},
		],
	});
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacy = await request(legacyApp).get("/api/models/buyers/1");
	assert.equal(legacy.status, 200);
	assert.deepEqual(legacy.body, [{ owned: true }]);
});

test("keys and buyers responses never contain apiKey or apiSecretKey fields or values", async () => {
	const stores = setup();
	const app = makeApp(stores);
	const ownerKeys = await request(app)
		.get("/api/keys/a@example.com")
		.set(...bearer(tokenA()));
	assert.equal(ownerKeys.status, 200);
	assert.deepEqual(Object.keys(ownerKeys.body).sort(), [
		"hasApiKey",
		"hasApiSecretKey",
		"success",
	]);
	const keysJson = JSON.stringify(ownerKeys.body);
	for (const forbidden of [
		'"apiKey"',
		'"apiSecretKey"',
		"key-a",
		"secret-a",
	]) {
		assert.equal(
			keysJson.includes(forbidden),
			false,
			`keys response leaked ${forbidden}`
		);
	}

	const add = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(add.status, 200);
	const ownerBuyers = await request(app)
		.get("/api/models/buyers/1")
		.set(...bearer(tokenA()));
	assert.equal(ownerBuyers.status, 200);
	assert.deepEqual(ownerBuyers.body, [{ owned: true }]);
	const buyersJson = JSON.stringify(ownerBuyers.body);
	for (const forbidden of [
		'"apiKey"',
		'"apiSecretKey"',
		"key-a",
		"secret-a",
	]) {
		assert.equal(
			buyersJson.includes(forbidden),
			false,
			`buyers response leaked ${forbidden}`
		);
	}

	const legacyStores = setup({
		users: [
			userDoc({
				_id: "user-legacy",
				user_id: 4,
				email: "legacy@example.com",
				apiKey: "legacy-key",
				apiSecretKey: "legacy-secret",
			}),
		],
		models: [
			{
				model_id: 1,
				model_name: "Legacy Model",
				price: 10,
				buyers: [
					{
						apiKey: "legacy-buyer-key",
						apiSecretKey: "legacy-buyer-secret",
					},
				],
			},
		],
	});
	const legacyApp = makeApp(legacyStores, { authRequired: false });
	const legacyKeys = await request(legacyApp).get("/api/keys/legacy@example.com");
	assert.equal(legacyKeys.status, 200);
	assert.deepEqual(Object.keys(legacyKeys.body).sort(), [
		"hasApiKey",
		"hasApiSecretKey",
		"success",
	]);
	const legacyKeysJson = JSON.stringify(legacyKeys.body);
	for (const forbidden of [
		'"apiKey"',
		'"apiSecretKey"',
		"legacy-key",
		"legacy-secret",
	]) {
		assert.equal(
			legacyKeysJson.includes(forbidden),
			false,
			`legacy keys response leaked ${forbidden}`
		);
	}

	const legacyBuyers = await request(legacyApp).get("/api/models/buyers/1");
	assert.equal(legacyBuyers.status, 200);
	assert.deepEqual(legacyBuyers.body, [{ owned: true }]);
	const legacyBuyersJson = JSON.stringify(legacyBuyers.body);
	for (const forbidden of [
		'"apiKey"',
		'"apiSecretKey"',
		"legacy-buyer-key",
		"legacy-buyer-secret",
	]) {
		assert.equal(
			legacyBuyersJson.includes(forbidden),
			false,
			`legacy buyers response leaked ${forbidden}`
		);
	}
});

test("GET /fetchAlpacaData uses per-user keys in auth mode and server client in legacy mode", async () => {
	const stores = setup();
	const calls = [];
	const alpacaFactory = (options) => {
		calls.push(options);
		return {
			getAccount: async () => ({
				account: options.keyId === "server-key" ? "server" : options.keyId,
			}),
		};
	};
	const app = makeApp(stores, {}, { alpacaFactory });
	const forA = await request(app)
		.get("/fetchAlpacaData")
		.set(...bearer(tokenA()));
	assert.equal(forA.status, 200);
	assert.deepEqual(forA.body, { account: "key-a" });
	assert.deepEqual(calls.at(-1), {
		keyId: "key-a",
		secretKey: "secret-a",
		paper: true,
	});

	const forB = await request(app)
		.get("/fetchAlpacaData")
		.set(...bearer(tokenB()));
	assert.equal(forB.status, 200);
	assert.deepEqual(forB.body, { account: "key-b" });

	const forC = await request(app)
		.get("/fetchAlpacaData")
		.set(...bearer(tokenC()));
	assert.equal(forC.status, 409);

	const anonymous = await request(app).get("/fetchAlpacaData");
	assert.equal(anonymous.status, 401);

	const legacyCalls = [];
	const legacyFactory = (options) => {
		legacyCalls.push(options);
		return { getAccount: async () => ({ account: "server" }) };
	};
	const legacyApp = makeApp(
		setup(),
		{
			authRequired: false,
			alpacaKeyId: "server-key",
			alpacaSecretKey: "server-secret",
		},
		{ alpacaFactory: legacyFactory }
	);
	const legacy = await request(legacyApp).get("/fetchAlpacaData");
	assert.equal(legacy.status, 200);
	assert.deepEqual(legacy.body, { account: "server" });
	assert.deepEqual(legacyCalls[0], {
		keyId: "server-key",
		secretKey: "server-secret",
		paper: true,
	});
});

test("secret sentinels never appear in responses or captured logs", async () => {
	const stores = setup();
	const { logger, raw } = createCaptureLogger();
	const app = makeApp(stores, { logBodies: true }, { logger });
	const sentinelKey = "SENTINEL-KEY-ABC";
	const sentinelSecret = "SENTINEL-SECRET-XYZ";

	const update = await request(app)
		.put("/api/updateKeys")
		.set(...bearer(tokenA()))
		.send({
			email: "a@example.com",
			apiKey: sentinelKey,
			apiSecretKey: sentinelSecret,
		});
	assert.equal(update.status, 200);
	const buyer = await request(app)
		.post("/api/models/buyers/add/1")
		.set(...bearer(tokenA()))
		.send({});
	assert.equal(buyer.status, 200);

	const output = `${raw()}\n${JSON.stringify(stores.state)}`;
	assert.equal(output.includes(sentinelKey), false);
	assert.equal(output.includes(sentinelSecret), false);
});
