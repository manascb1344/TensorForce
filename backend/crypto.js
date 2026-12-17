import crypto from "node:crypto";

const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const ENVELOPE_PREFIX = "tfk:v1:";
const VERSION = "v1";
const KEY_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]+={0,2})?$/;

const normalizeKey = (key) => {
	if (Buffer.isBuffer(key)) {
		if (key.length !== KEY_LENGTH) {
			throw new Error("Invalid encryption key");
		}
		return key;
	}
	if (typeof key === "string") {
		return parseEncryptionKey(key);
	}
	throw new Error("Invalid encryption key");
};

export function parseEncryptionKey(raw) {
	if (typeof raw !== "string") {
		throw new Error("Invalid encryption key");
	}
	const value = raw.trim();
	if (!value) {
		throw new Error("Invalid encryption key");
	}
	let buffer;
	if (/^[0-9a-fA-F]{64}$/.test(value)) {
		buffer = Buffer.from(value, "hex");
	} else {
		if (!BASE64_PATTERN.test(value)) {
			throw new Error("Invalid encryption key");
		}
		buffer = Buffer.from(value, "base64");
		if (buffer.length !== KEY_LENGTH) {
			throw new Error("Invalid encryption key");
		}
		const canonical = buffer.toString("base64").replace(/=+$/, "");
		if (canonical !== value.replace(/=+$/, "")) {
			throw new Error("Invalid encryption key");
		}
	}
	if (buffer.length !== KEY_LENGTH) {
		throw new Error("Invalid encryption key");
	}
	return buffer;
}

export function isEncrypted(value) {
	return typeof value === "string" && value.startsWith("tfk:");
}

const parseEnvelope = (envelope) => {
	const parts = envelope.split(":");
	if (parts.length !== 6 || parts[0] !== "tfk" || parts[1] !== VERSION) {
		throw new Error("Malformed secret envelope");
	}
	const [, , keyId, ivB64, tagB64, ciphertextB64] = parts;
	if (!KEY_ID_PATTERN.test(keyId)) {
		throw new Error("Malformed secret envelope");
	}
	if (
		!BASE64_PATTERN.test(ivB64) ||
		!BASE64_PATTERN.test(tagB64) ||
		!BASE64_PATTERN.test(ciphertextB64)
	) {
		throw new Error("Malformed secret envelope");
	}
	const iv = Buffer.from(ivB64, "base64");
	const tag = Buffer.from(tagB64, "base64");
	const ciphertext = Buffer.from(ciphertextB64, "base64");
	if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
		throw new Error("Malformed secret envelope");
	}
	return { keyId, iv, tag, ciphertext };
};

const setAad = (cipher, aad) => {
	if (aad !== undefined && aad !== null && aad !== "") {
		cipher.setAAD(Buffer.from(String(aad), "utf8"));
	}
};

export function encryptSecret(plaintext, { key, keyId = "v1", aad } = {}) {
	if (typeof plaintext !== "string") {
		throw new Error("Secret must be a string");
	}
	const keyBuffer = normalizeKey(key);
	const resolvedKeyId = keyId === undefined || keyId === null ? "v1" : String(keyId);
	if (!KEY_ID_PATTERN.test(resolvedKeyId)) {
		throw new Error("Invalid key id");
	}
	const iv = crypto.randomBytes(IV_LENGTH);
	const cipher = crypto.createCipheriv("aes-256-gcm", keyBuffer, iv);
	setAad(cipher, aad);
	const ciphertext = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();
	return `${ENVELOPE_PREFIX}${resolvedKeyId}:${iv.toString("base64")}:${tag.toString(
		"base64"
	)}:${ciphertext.toString("base64")}`;
}

export function decryptSecret(
	envelope,
	{ key, aad, allowLegacyPlaintext = false } = {}
) {
	if (typeof envelope !== "string" || envelope.length === 0) {
		throw new Error("Unable to decrypt secret");
	}
	if (isEncrypted(envelope)) {
		try {
			if (!envelope.startsWith(ENVELOPE_PREFIX)) {
				throw new Error("Unsupported secret envelope");
			}
			const { iv, tag, ciphertext } = parseEnvelope(envelope);
			const keyBuffer = normalizeKey(key);
			const decipher = crypto.createDecipheriv("aes-256-gcm", keyBuffer, iv);
			setAad(decipher, aad);
			decipher.setAuthTag(tag);
			const plaintext = Buffer.concat([
				decipher.update(ciphertext),
				decipher.final(),
			]).toString("utf8");
			return plaintext;
		} catch {
			throw new Error("Unable to decrypt secret");
		}
	}
	if (allowLegacyPlaintext) {
		return envelope;
	}
	throw new Error("Unable to decrypt secret");
}

export function secretFingerprint(value, key) {
	if (typeof value !== "string") {
		throw new Error("Secret value must be a string");
	}
	const keyBuffer = normalizeKey(key);
	return crypto
		.createHmac("sha256", keyBuffer)
		.update(value, "utf8")
		.digest("hex");
}
