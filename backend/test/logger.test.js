import test from "node:test";
import assert from "node:assert/strict";
import { createLogger, redact } from "../src/utils/logger.js";

const makeCapture = () => {
	const lines = [];
	const stream = {
		write(chunk) {
			lines.push(chunk);
			return true;
		},
	};
	const parse = () =>
		lines
			.join("")
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line));
	return { stream, parse };
};

test("redact removes sensitive keys case-insensitively in nested objects and arrays", () => {
	const risky = {
		apiKey: "secret123",
		API_SECRET_KEY: "secret456",
		api_key: "secret789",
		nested: {
			apiSecretKey: "s2",
			list: [{ authorization: "Bearer tok" }, { Cookie: "cookieval" }],
			headers: {
				"set-cookie": "sid=abc",
				"APCA-API-KEY-ID": "pk",
				"apca-api-secret-key": "sk",
			},
			mongoUri: "mongodb://user:pass@host/db",
			mongodb_uri: "mongodb://user:pass@host/db2",
			password: "pw",
			secret: "shh",
			token: "tk-sentinel-value",
		},
	};

	const output = redact(risky);
	const serialized = JSON.stringify(output);

	for (const sentinel of [
		"secret123",
		"secret456",
		"secret789",
		"s2",
		"tk-sentinel-value",
		"cookieval",
		"sid=abc",
		'"pk"',
		'"sk"',
		"user:pass",
		'"pw"',
		'"shh"',
	]) {
		assert.equal(serialized.includes(sentinel), false, `leaked ${sentinel}`);
	}
	assert.equal(output.apiKey, "[REDACTED]");
	assert.equal(output.API_SECRET_KEY, "[REDACTED]");
	assert.equal(output.nested.list[0].authorization, "[REDACTED]");
	assert.equal(output.nested.list[1].Cookie, "[REDACTED]");
	assert.equal(output.nested.headers["set-cookie"], "[REDACTED]");
	assert.equal(output.nested.headers["APCA-API-KEY-ID"], "[REDACTED]");
	assert.equal(output.nested.headers["apca-api-secret-key"], "[REDACTED]");
	assert.equal(output.nested.mongoUri, "[REDACTED]");
	assert.equal(output.nested.mongodb_uri, "[REDACTED]");
	assert.equal(output.nested.password, "[REDACTED]");
	assert.equal(output.nested.secret, "[REDACTED]");
	assert.equal(output.nested.token, "[REDACTED]");
});

test("redact does not throw on circular or deeply nested objects", () => {
	const circular = { name: "root", child: {} };
	circular.child.parent = circular;
	circular.self = circular;

	let deep = { leaf: "value" };
	for (let i = 0; i < 30; i += 1) {
		deep = { next: deep };
	}

	assert.doesNotThrow(() => redact(circular));
	assert.doesNotThrow(() => redact(deep));
	const circularOut = redact(circular);
	assert.equal(circularOut.self, "[Circular]");
	assert.equal(circularOut.child.parent, "[Circular]");
	assert.ok(JSON.stringify(redact(deep)).includes("[MaxDepth]"));
});

test("redact strips CR/LF/ANSI and caps string lengths", () => {
	const raw = `line1\r\nline2\u001b[31mred\u001b[0m${"x".repeat(5000)}`;
	const out = redact({ value: raw }, { maxStringLength: 100 });
	assert.equal(out.value.includes("\n"), false);
	assert.equal(out.value.includes("\r"), false);
	assert.equal(out.value.includes("\u001b"), false);
	assert.ok(out.value.length <= 120);
});

test("redact serializes Error as name/message/code only", () => {
	const err = new Error("boom\nmessage");
	err.code = "E_BOOM";
	err.apiKey = "sentinel-secret";
	err.config = { headers: { authorization: "Bearer sentinel-token" } };

	const output = redact(err);
	assert.deepEqual(Object.keys(output).sort(), ["code", "message", "name"]);
	assert.equal(output.name, "Error");
	assert.equal(output.message, "boom message");
	assert.equal(output.code, "E_BOOM");
	const serialized = JSON.stringify(output);
	assert.equal(serialized.includes("sentinel-secret"), false);
	assert.equal(serialized.includes("sentinel-token"), false);
});

test("createLogger writes one JSON object per line with level filtering and bindings", () => {
	const { stream, parse } = makeCapture();
	const logger = createLogger({
		level: "info",
		stream,
		service: "test-service",
		version: "1.2.3",
	});
	const child = logger.child({ requestId: "req-1" });

	logger.debug("hidden debug");
	child.info("hello", { status: 200 });
	child.error("failed", {
		apiKey: "sentinel-key",
		error: Object.assign(new Error("oops"), { apiSecretKey: "sentinel-err" }),
	});
	logger.warn("short line\nwith\rcontrols\u001b[31m");

	const lines = stream.write ? parse() : [];
	assert.equal(lines.length, 3);

	for (const entry of lines) {
		assert.equal(typeof entry.time, "string");
		assert.ok(!Number.isNaN(Date.parse(entry.time)));
		assert.equal(entry.service, "test-service");
		assert.equal(entry.version, "1.2.3");
	}

	assert.equal(lines[0].level, "info");
	assert.equal(lines[0].msg, "hello");
	assert.equal(lines[0].requestId, "req-1");
	assert.equal(lines[0].status, 200);

	assert.equal(lines[1].level, "error");
	assert.equal(lines[1].msg, "failed");
	assert.equal(lines[1].apiKey, "[REDACTED]");
	assert.equal(lines[1].error.name, "Error");
	assert.equal(lines[1].error.message, "oops");
	const rawOutput = lines.map((entry) => JSON.stringify(entry)).join("\n");
	assert.equal(rawOutput.includes("sentinel-key"), false);
	assert.equal(rawOutput.includes("sentinel-err"), false);
	assert.equal(rawOutput.includes("hidden debug"), false);

	assert.equal(lines[2].msg.includes("\n"), false);
	assert.equal(lines[2].msg.includes("\r"), false);
	assert.equal(lines[2].msg.includes("\u001b"), false);
});

test("logger does not log request bodies by default when called with metadata", () => {
	const { stream, parse } = makeCapture();
	const logger = createLogger({ level: "debug", stream });
	logger.info("request completed", { requestId: "r1", status: 200 });
	const entries = parse();
	assert.equal(entries.length, 1);
	assert.equal("requestBody" in entries[0], false);
	assert.equal("responseBody" in entries[0], false);
});
