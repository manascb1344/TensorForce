import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../app.js";
import { createAuthMiddleware, getIdentity } from "../auth.js";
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
		hasApiKey: true,
		hasApiSecretKey: true,
	});
	assert.equal(res.headers["cache-control"], "no-store");
	const serialized = JSON.stringify(res.body);
	assert.equal(serialized.includes('"apiKey"'), false);
	assert.equal(serialized.includes('"apiSecretKey"'), false);
	assert.equal(serialized.includes("owner-key"), false);
	assert.equal(serialized.includes("owner-secret"), false);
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
		hasApiKey: true,
		hasApiSecretKey: true,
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
	assert.equal(legacy.body.hasApiKey, true);
	assert.equal(legacy.body.hasApiSecretKey, true);
	assert.equal("apiKey" in legacy.body, false);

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

test("getIdentity reads namespaced claims with standard fallback and trailing-slash tolerance", () => {
	const namespace = "https://claims.example.com";
	const namespacedPayload = {
		sub: "auth0|1",
		[`${namespace}/email`]: " Namespaced@Example.com ",
		[`${namespace}/email_verified`]: false,
	};
	const noSlash = getIdentity({
		auth: { payload: namespacedPayload },
		auth0ClaimNamespace: namespace,
	});
	assert.equal(noSlash.email, "Namespaced@Example.com");
	assert.equal(noSlash.emailVerified, false);

	const withSlash = getIdentity({
		auth: { payload: namespacedPayload },
		auth0ClaimNamespace: `${namespace}/`,
	});
	assert.deepEqual(withSlash, noSlash);

	const precedence = getIdentity({
		auth: {
			payload: {
				sub: "auth0|1",
				email: "standard@example.com",
				email_verified: false,
				[`${namespace}/email_verified`]: true,
			},
		},
		auth0ClaimNamespace: namespace,
	});
	assert.equal(precedence.email, "standard@example.com");
	assert.equal(precedence.emailVerified, true);

	const fallback = getIdentity({
		auth: {
			payload: {
				sub: "auth0|1",
				email: "standard@example.com",
				email_verified: false,
			},
		},
		auth0ClaimNamespace: `${namespace}/`,
	});
	assert.equal(fallback.email, "standard@example.com");
	assert.equal(fallback.emailVerified, false);
});

test("createAuthMiddleware stores the configured claim namespace on req", () => {
	const middleware = createAuthMiddleware({
		authRequired: false,
		auth0ClaimNamespace: "https://claims.example.com/",
	});
	const req = { headers: {} };
	let nextCalled = false;
	const res = { setHeader() {}, status() { return { json() {} }; } };
	middleware(req, res, () => {
		nextCalled = true;
	});
	assert.equal(req.auth0ClaimNamespace, "https://claims.example.com");
	assert.equal(nextCalled, true);
});

test("namespaced Auth0 claims authenticate and reject unverified claims", async () => {
	const namespace = "https://claims.example.com";
	const namespacedEmail = `${namespace}/email`;
	const namespacedVerified = `${namespace}/email_verified`;
	const { UserDetails } = createFakeStores({
		users: [encryptedUserDoc()],
	});
	const app = createApp({
		config: makeAuthConfig(fixture, {
			auth0ClaimNamespace: `${namespace}/`,
		}),
		UserDetails,
	});

	const namespacedToken = fixture.token({
		email: undefined,
		email_verified: undefined,
		[namespacedEmail]: "a@example.com",
		[namespacedVerified]: true,
	});
	const allowed = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", `Bearer ${namespacedToken}`);
	assert.equal(allowed.status, 200);
	assert.deepEqual(allowed.body, {
		success: true,
		hasApiKey: true,
		hasApiSecretKey: true,
	});

	const standardFallback = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", `Bearer ${fixture.token()}`);
	assert.equal(standardFallback.status, 200);

	const unverifiedToken = fixture.token({
		email: "a@example.com",
		email_verified: true,
		[namespacedEmail]: "a@example.com",
		[namespacedVerified]: false,
	});
	const unverified = await request(app)
		.get("/api/keys/a@example.com")
		.set("Authorization", `Bearer ${unverifiedToken}`);
	assert.equal(unverified.status, 403);
	assert.deepEqual(unverified.body, { error: "Forbidden" });

	const namespacedOnlyUnverified = fixture.token({
		email: undefined,
		email_verified: undefined,
		[namespacedEmail]: "a@example.com",
		[namespacedVerified]: false,
	});
	const authRejected = await request(app)
		.post("/api/authenticate")
		.set("Authorization", `Bearer ${namespacedOnlyUnverified}`)
		.send({});
	assert.equal(authRejected.status, 403);
	assert.deepEqual(authRejected.body, { error: "Email not verified" });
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
