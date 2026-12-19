import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import request from "supertest";
import { createApp } from "../app.js";
import { validateConfig } from "../config.js";
import {
	parseEncryptionKey,
	encryptSecret,
	decryptSecret,
	secretFingerprint,
	isEncrypted,
} from "../crypto.js";

const KEY_HEX = "00112233445566778899aabbccddeeff".repeat(2);
const KEY_BASE64 = Buffer.from(KEY_HEX, "hex").toString("base64");
const OTHER_KEY_HEX = "ffeeddccbbaa99887766554433221100".repeat(2);
const AAD = "user:7:apiKey";

test("parseEncryptionKey accepts strict 32-byte base64 and 64-char hex", () => {
	const fromHex = parseEncryptionKey(KEY_HEX);
	const fromBase64 = parseEncryptionKey(KEY_BASE64);
	assert.equal(fromHex.length, 32);
	assert.equal(fromBase64.length, 32);
	assert.deepEqual(fromHex, fromBase64);
	assert.equal(parseEncryptionKey(KEY_BASE64.replace(/=+$/, "")).length, 32);
});

test("parseEncryptionKey rejects invalid encodings and lengths", () => {
	const invalid = [
		"",
		"short",
		"0".repeat(63),
		"0".repeat(65),
		"g".repeat(64),
		Buffer.alloc(31).toString("base64"),
		Buffer.alloc(33).toString("base64"),
		"not base64 $$$",
		null,
		1234,
	];
	for (const value of invalid) {
		assert.throws(() => parseEncryptionKey(value), /Invalid encryption key/);
	}
});

test("encryptSecret and decryptSecret roundtrip with AAD and envelope format", () => {
	const key = parseEncryptionKey(KEY_HEX);
	const envelope = encryptSecret("my-secret-key", { key, keyId: "v1", aad: AAD });
	assert.equal(isEncrypted(envelope), true);
	assert.match(envelope, /^tfk:v1:v1:/);
	const parts = envelope.split(":");
	assert.equal(parts.length, 6);
	assert.equal(parts[0], "tfk");
	assert.equal(parts[1], "v1");
	assert.equal(parts[2], "v1");
	assert.equal(Buffer.from(parts[3], "base64").length, 12);
	assert.equal(Buffer.from(parts[4], "base64").length, 16);
	assert.equal(
		decryptSecret(envelope, { key, aad: AAD }),
		"my-secret-key"
	);
});

test("encryptSecret uses a fresh random IV for every encryption", () => {
	const key = parseEncryptionKey(KEY_HEX);
	const first = encryptSecret("same-secret", { key, keyId: "v1", aad: AAD });
	const second = encryptSecret("same-secret", { key, keyId: "v1", aad: AAD });
	assert.notEqual(first, second);
	const firstParts = first.split(":");
	const secondParts = second.split(":");
	assert.notDeepEqual(firstParts[3], secondParts[3]);
	assert.notDeepEqual(firstParts[5], secondParts[5]);
	assert.equal(decryptSecret(first, { key, aad: AAD }), "same-secret");
	assert.equal(decryptSecret(second, { key, aad: AAD }), "same-secret");
});

test("decryptSecret fails closed on tamper, wrong key, wrong AAD and field swap", () => {
	const key = parseEncryptionKey(KEY_HEX);
	const otherKey = parseEncryptionKey(OTHER_KEY_HEX);
	const envelope = encryptSecret("secret-value", { key, keyId: "v1", aad: AAD });
	const parts = envelope.split(":");
	const ciphertext = Buffer.from(parts[5], "base64");
	ciphertext[0] ^= 0x01;
	parts[5] = ciphertext.toString("base64");
	const tamperedCiphertext = parts.join(":");
	assert.throws(
		() => decryptSecret(tamperedCiphertext, { key, aad: AAD }),
		/Unable to decrypt secret/
	);

	const tagParts = envelope.split(":");
	const tag = Buffer.from(tagParts[4], "base64");
	tag[0] ^= 0x01;
	tagParts[4] = tag.toString("base64");
	const tamperedTag = tagParts.join(":");
	assert.throws(
		() => decryptSecret(tamperedTag, { key, aad: AAD }),
		/Unable to decrypt secret/
	);

	assert.throws(
		() => decryptSecret(envelope, { key: otherKey, aad: AAD }),
		/Unable to decrypt secret/
	);
	assert.throws(
		() => decryptSecret(envelope, { key, aad: "user:7:apiSecretKey" }),
		/Unable to decrypt secret/
	);
	assert.throws(
		() => decryptSecret(envelope, { key, aad: "user:8:apiKey" }),
		/Unable to decrypt secret/
	);
});

test("decryptSecret rejects malformed envelopes even when legacy is allowed", () => {
	const key = parseEncryptionKey(KEY_HEX);
	for (const value of [
		"tfk:v1:bad",
		"tfk:v2:v1:aaaa:bbbb:cccc",
		"tfk:v1:v1:notbase64!:AAAA:AAAA",
		"tfk:v1:v1:AAAA:AAAA",
	]) {
		assert.throws(
			() =>
				decryptSecret(value, { key, aad: AAD, allowLegacyPlaintext: true }),
			/Unable to decrypt secret/
		);
	}
});

test("legacy plaintext passthrough only applies when explicitly allowed", () => {
	const key = parseEncryptionKey(KEY_HEX);
	assert.equal(
		decryptSecret("plain-legacy-key", {
			key,
			aad: AAD,
			allowLegacyPlaintext: true,
		}),
		"plain-legacy-key"
	);
	assert.equal(
		decryptSecret("plain-legacy-key", {
			key: null,
			aad: AAD,
			allowLegacyPlaintext: true,
		}),
		"plain-legacy-key"
	);
	assert.throws(
		() =>
			decryptSecret("plain-legacy-key", {
				key,
				aad: AAD,
				allowLegacyPlaintext: false,
			}),
		/Unable to decrypt secret/
	);
	assert.equal(isEncrypted("plain-legacy-key"), false);
});

test("secretFingerprint is deterministic HMAC-SHA256 hex", () => {
	const key = parseEncryptionKey(KEY_HEX);
	const otherKey = parseEncryptionKey(OTHER_KEY_HEX);
	const first = secretFingerprint("api-key-value", key);
	const second = secretFingerprint("api-key-value", key);
	assert.equal(first, second);
	assert.match(first, /^[0-9a-f]{64}$/);
	const expected = crypto
		.createHmac("sha256", key)
		.update("api-key-value", "utf8")
		.digest("hex");
	assert.equal(first, expected);
	assert.notEqual(secretFingerprint("api-key-value", otherKey), first);
	assert.notEqual(secretFingerprint("different-value", key), first);
	assert.throws(() => secretFingerprint("value", "short"), /Invalid encryption key/);
});

test("validateConfig rejects missing or invalid encryption key in production", () => {
	const base = {
		nodeEnv: "production",
		auth0Domain: "tenant.example.com",
		auth0Audience: "https://tensorforce-api",
		corsOrigins: ["https://app.example.com"],
	};
	assert.throws(
		() => validateConfig({ ...base }),
		/API_KEY_ENCRYPTION_KEY is required/
	);
	assert.throws(
		() => validateConfig({ ...base, apiKeyEncryptionKey: "too-short" }),
		/32-byte base64 or 64-hex/
	);
	assert.doesNotThrow(() =>
		validateConfig({ ...base, apiKeyEncryptionKey: KEY_HEX })
	);
});

test("non-production key writes without an encryption key return 503", async () => {
	const app = createApp({
		config: {
			corsOrigins: [],
			apiKeyEncryptionKey: "",
			metricsEnabled: false,
		},
		UserDetails: {},
	});
	const res = await request(app).put("/api/updateKeys").send({
		email: "a@b.com",
		apiKey: "key-value",
		apiSecretKey: "secret-value",
	});
	assert.equal(res.status, 503);
	assert.deepEqual(res.body, { error: "Key encryption is not configured" });
	assert.match(res.body.error, /encryption/i);
});
