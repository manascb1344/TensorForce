import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { getIdentity } from "../auth.js";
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

const key = parseEncryptionKey(TEST_ENCRYPTION_KEY);

const encryptedUserDoc = ({
	_id = "user-doc-1",
	user_id = 1,
	email = "a@example.com",
	auth0Sub = "auth0|user-a",
} = {}) => ({
	_id,
	user: [
		{
			user_id,
			username: "user",
			email,
			auth0Sub,
			apiKey: encryptSecret("owner-key", {
				key,
				keyId: "v1",
				aad: `user:${user_id}:apiKey`,
			}),
			apiSecretKey: encryptSecret("owner-secret", {
				key,
				keyId: "v1",
				aad: `user:${user_id}:apiSecretKey`,
			}),
		},
	],
});

test("valid RS256 token reaches an owner-protected route", async () => {
	const { UserDetails } = createFakeStores({
		users: [encryptedUserDoc()],
	});
	const app = createApp({
		config: makeAuthConfig(fixture),
		UserDetails,
	});
	const token = fixture.token();
	const res = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", `Bearer ${token}`);
	assert.equal(res.status, 200);
	assert.deepEqual(res.body, {
		success: true,
		apiKey: "owner-key",
		apiSecretKey: "owner-secret",
	});
	assert.equal(res.headers["cache-control"], "no-store");
});

test("missing and invalid tokens are rejected with 401 Unauthorized", async () => {
	const { UserDetails } = createFakeStores({
		users: [encryptedUserDoc()],
	});
	const app = createApp({
		config: makeAuthConfig(fixture),
		UserDetails,
	});

	const missing = await request(app).get("/api/keys/a@example.com");
	assert.equal(missing.status, 401);
	assert.deepEqual(missing.body, { error: "Unauthorized" });
	assert.match(missing.headers["www-authenticate"], /Bearer/);

	const now = Math.floor(Date.now() / 1000);
	const invalidTokens = [
		fixture.token({ aud: "https://wrong-audience" }),
		fixture.token({ iss: "https://other-tenant.example.com/" }),
		fixture.token({ iss: fixture.issuer.replace(/\/$/, "") }),
		fixture.token({ exp: now - 60 }),
		fixture.signToken({
			header: { alg: "none", typ: "JWT" },
			payload: fixture.defaultClaims(),
		}),
		fixture.signToken({
			header: { alg: "HS256", typ: "JWT", kid: "test-key-1" },
			payload: fixture.defaultClaims(),
		}),
	];

	for (const token of invalidTokens) {
		const res = await request(app)
			.get("/api/keys/a@example.com")
			.set("Authorization", `Bearer ${token}`);
		assert.equal(res.status, 401);
		assert.deepEqual(res.body, { error: "Unauthorized" });
		assert.match(res.headers["www-authenticate"], /Bearer/);
	}
});

test("issuer comparison requires the exact trailing slash", async () => {
	const { UserDetails } = createFakeStores({
		users: [encryptedUserDoc()],
	});
	const app = createApp({
		config: makeAuthConfig(fixture),
		UserDetails,
	});
	const withSlash = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", `Bearer ${fixture.token({ iss: fixture.issuer })}`);
	assert.equal(withSlash.status, 200);
	const withoutSlash = await request(app)
		.get("/api/keys/a@example.com")
		.set(
			"Authorization",
			`Bearer ${fixture.token({ iss: fixture.issuer.replace(/\/$/, "") })}`
		);
	assert.equal(withoutSlash.status, 401);
});

test("production startup throws for missing Auth0, encryption or CORS config", () => {
	const validProduction = {
		nodeEnv: "production",
		auth0Domain: "tenant.example.com",
		auth0Audience: fixture.audience,
		auth0Issuer: fixture.issuer,
		auth0JwksUri: fixture.jwksUri,
		apiKeyEncryptionKey: TEST_ENCRYPTION_KEY,
		corsOrigins: ["https://app.example.com"],
		metricsEnabled: false,
	};
	assert.doesNotThrow(() => createApp({ config: validProduction }));
	for (const patch of [
		{ auth0Domain: "" },
		{ auth0Audience: "" },
		{ apiKeyEncryptionKey: "" },
		{ apiKeyEncryptionKey: "short-key" },
		{ corsOrigins: [] },
	]) {
		assert.throws(
			() => createApp({ config: { ...validProduction, ...patch } }),
			/Invalid configuration/
		);
	}
});

test("production anonymous route is 401 and valid owner route is 200", async () => {
	const { UserDetails } = createFakeStores({
		users: [encryptedUserDoc()],
	});
	const app = createApp({
		config: {
			nodeEnv: "production",
			auth0Domain: "tenant.example.com",
			auth0Audience: fixture.audience,
			auth0Issuer: fixture.issuer,
			auth0JwksUri: fixture.jwksUri,
			apiKeyEncryptionKey: TEST_ENCRYPTION_KEY,
			corsOrigins: ["https://app.example.com"],
			metricsEnabled: false,
		},
		UserDetails,
	});
	const anonymous = await request(app).get("/api/keys/a@example.com");
	assert.equal(anonymous.status, 401);
	assert.deepEqual(anonymous.body, { error: "Unauthorized" });

	const owner = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", `Bearer ${fixture.token()}`);
	assert.equal(owner.status, 200);
	assert.deepEqual(owner.body, {
		success: true,
		apiKey: "owner-key",
		apiSecretKey: "owner-secret",
	});
});

test("non-production without AUTH_REQUIRED keeps legacy access but verifies provided tokens", async () => {
	const { UserDetails } = createFakeStores({
		users: [encryptedUserDoc()],
	});
	const app = createApp({
		config: makeAuthConfig(fixture, { authRequired: false }),
		UserDetails,
	});
	const legacy = await request(app).get("/api/keys/a@example.com");
	assert.equal(legacy.status, 200);
	assert.equal(legacy.body.apiKey, "owner-key");

	const invalid = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", "Bearer not-a-real-token");
	assert.equal(invalid.status, 401);
	assert.deepEqual(invalid.body, { error: "Unauthorized" });
});

test("getIdentity only exposes email when the claim is present and flags verification", () => {
	const withoutEmail = getIdentity({
		auth: { payload: { sub: "auth0|1", scope: "read:keys trade:write" } },
	});
	assert.deepEqual(withoutEmail, {
		sub: "auth0|1",
		emailVerified: true,
		scopes: ["read:keys", "trade:write"],
	});
	assert.equal("email" in withoutEmail, false);

	const unverified = getIdentity({
		auth: {
			payload: {
				sub: "auth0|1",
				email: "a@example.com",
				email_verified: false,
			},
		},
	});
	assert.equal(unverified.email, "a@example.com");
	assert.equal(unverified.emailVerified, false);
	assert.deepEqual(unverified.scopes, []);
});

test("authentication identity rules enforce verified email, sub binding and email claims", async () => {
	const { UserDetails, state } = createFakeStores({
		users: [
			{
				user: [
					{
						user_id: 1,
						email: "linked@example.com",
						auth0Sub: "auth0|linked",
					},
				],
			},
			{
				user: [
					{
						user_id: 2,
						email: "unlinked@example.com",
					},
				],
			},
		],
	});
	const app = createApp({
		config: makeAuthConfig(fixture),
		UserDetails,
	});

	const unverified = await request(app)
		.post("/api/authenticate")
		.set(
			"Authorization",
			`Bearer ${fixture.token({
				sub: "auth0|attacker",
				email: "linked@example.com",
				email_verified: false,
			})}`
		)
		.send({});
	assert.equal(unverified.status, 403);

	const conflict = await request(app)
		.post("/api/authenticate")
		.set(
			"Authorization",
			`Bearer ${fixture.token({
				sub: "auth0|attacker",
				email: "linked@example.com",
			})}`
		)
		.send({});
	assert.equal(conflict.status, 409);

	const missingClaim = fixture.token({
		sub: "auth0|no-email-user",
		email: undefined,
	});
	const noEmail = await request(app)
		.post("/api/authenticate")
		.set("Authorization", `Bearer ${missingClaim}`)
		.send({});
	assert.equal(noEmail.status, 400);
	assert.deepEqual(noEmail.body, { error: "Email claim required" });

	const linked = await request(app)
		.post("/api/authenticate")
		.set(
			"Authorization",
			`Bearer ${fixture.token({
				sub: "auth0|unlinked",
				email: "unlinked@example.com",
			})}`
		)
		.send({});
	assert.equal(linked.status, 200);
	assert.equal(state.users[1].user[0].auth0Sub, "auth0|unlinked");
});
