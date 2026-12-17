import crypto from "node:crypto";
import { createServer } from "node:http";
import { createLogger } from "../src/utils/logger.js";

const base64url = (input) =>
	Buffer.from(input)
		.toString("base64")
		.replace(/=/g, "")
		.replace(/\+/g, "-")
		.replace(/\//g, "_");

export const TEST_ENCRYPTION_KEY = "0123456789abcdef".repeat(4);

export async function createJwksFixture() {
	const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
		modulusLength: 2048,
	});
	const jwk = publicKey.export({ format: "jwk" });
	const jwks = {
		keys: [
			{
				...jwk,
				kid: "test-key-1",
				alg: "RS256",
				use: "sig",
			},
		],
	};
	const issuer = "https://tenant.example.com/";
	const audience = "https://tensorforce-api";

	const httpServer = createServer((req, res) => {
		if (req.url === "/.well-known/jwks.json") {
			res.setHeader("Content-Type", "application/json");
			res.end(JSON.stringify(jwks));
			return;
		}
		res.statusCode = 404;
		res.end("{}");
	});
	await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
	const { port } = httpServer.address();
	const jwksUri = `http://127.0.0.1:${port}/.well-known/jwks.json`;

	const signToken = ({
		header = { alg: "RS256", typ: "JWT", kid: "test-key-1" },
		payload = {},
	} = {}) => {
		const encodedHeader = base64url(JSON.stringify(header));
		const encodedPayload = base64url(JSON.stringify(payload));
		const signingInput = `${encodedHeader}.${encodedPayload}`;
		if (header.alg === "none") {
			return `${signingInput}.`;
		}
		if (header.alg === "HS256") {
			const signature = crypto
				.createHmac("sha256", "shared-secret")
				.update(signingInput)
				.digest();
			return `${signingInput}.${base64url(signature)}`;
		}
		const signature = crypto.sign(
			"RSA-SHA256",
			Buffer.from(signingInput),
			privateKey
		);
		return `${signingInput}.${base64url(signature)}`;
	};

	const defaultClaims = (overrides = {}) => {
		const now = Math.floor(Date.now() / 1000);
		return {
			iss: issuer,
			aud: audience,
			sub: "auth0|user-a",
			email: "a@example.com",
			email_verified: true,
			iat: now,
			exp: now + 3600,
			scope: "read:keys write:keys trade:write",
			...overrides,
		};
	};

	const token = (overrides = {}, headerOverrides = {}) =>
		signToken({
			header: { alg: "RS256", typ: "JWT", kid: "test-key-1", ...headerOverrides },
			payload: defaultClaims(overrides),
		});

	return {
		issuer,
		audience,
		jwksUri,
		publicKey,
		privateKey,
		signToken,
		token,
		defaultClaims,
		close: () =>
			new Promise((resolve, reject) =>
				httpServer.close((error) => (error ? reject(error) : resolve()))
			),
	};
}

export const makeAuthConfig = (fixture, overrides = {}) => ({
	nodeEnv: "development",
	authRequired: true,
	auth0Domain: "tenant.example.com",
	auth0Audience: fixture.audience,
	auth0Issuer: fixture.issuer,
	auth0JwksUri: fixture.jwksUri,
	apiKeyEncryptionKey: TEST_ENCRYPTION_KEY,
	corsOrigins: ["http://localhost:5173"],
	logLevel: "silent",
	metricsEnabled: false,
	cacheTtlMs: 0,
	...overrides,
});

export function createCaptureLogger() {
	const chunks = [];
	const stream = {
		write(chunk) {
			chunks.push(String(chunk));
			return true;
		},
	};
	return {
		logger: createLogger({ level: "debug", stream, service: "test" }),
		raw: () => chunks.join(""),
		entries: () =>
			chunks
				.join("")
				.split("\n")
				.filter(Boolean)
				.map((line) => JSON.parse(line)),
	};
}
