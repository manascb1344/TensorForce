import test from "node:test";
import assert from "node:assert/strict";
import { createShutdown } from "../src/utils/shutdown.js";

test("shutdown is idempotent across repeated signals", async () => {
	let serverCloses = 0;
	let dbCloses = 0;
	const exits = [];
	let closedResolve;
	const serverClosed = new Promise((resolve) => {
		closedResolve = resolve;
	});
	const server = {
		close(callback) {
			serverCloses += 1;
			closedResolve();
			setImmediate(callback);
		},
	};
	const shutdown = createShutdown({
		server,
		close: async () => {
			dbCloses += 1;
		},
		timeoutMs: 500,
		exit: (code) => exits.push(code),
	});

	const first = shutdown("SIGINT");
	const second = shutdown("SIGTERM");
	await Promise.all([first, second]);
	await serverClosed;
	assert.equal(serverCloses, 1);
	assert.equal(dbCloses, 1);
	assert.deepEqual(exits, [0]);
});

test("hanging server close exits within shutdownTimeoutMs", async () => {
	let serverCloses = 0;
	let dbCloses = 0;
	const exits = [];
	const shutdown = createShutdown({
		server: {
			close() {
				serverCloses += 1;
			},
		},
		close: async () => {
			dbCloses += 1;
		},
		timeoutMs: 40,
		exit: (code) => exits.push(code),
	});

	const startedAt = Date.now();
	const first = shutdown("SIGTERM");
	const second = shutdown("SIGTERM");
	await Promise.all([first, second]);
	const elapsed = Date.now() - startedAt;
	assert.ok(elapsed < 400, `shutdown took too long: ${elapsed}ms`);
	assert.equal(serverCloses, 1);
	assert.equal(dbCloses, 0);
	assert.deepEqual(exits, [1]);
});

test("hanging database close exits within shutdownTimeoutMs", async () => {
	let dbCloses = 0;
	const exits = [];
	const shutdown = createShutdown({
		server: { close: (callback) => callback() },
		close: () => {
			dbCloses += 1;
			return new Promise(() => {});
		},
		timeoutMs: 40,
		exit: (code) => exits.push(code),
	});

	const startedAt = Date.now();
	await shutdown("SIGINT");
	const elapsed = Date.now() - startedAt;
	assert.ok(elapsed < 400, `shutdown took too long: ${elapsed}ms`);
	assert.equal(dbCloses, 1);
	assert.deepEqual(exits, [1]);
});

test("shutdown errors exit non-zero", async () => {
	const exits = [];
	const logs = [];
	const logger = {
		info: (msg, meta) => logs.push({ level: "info", msg, meta }),
		error: (msg, meta) => logs.push({ level: "error", msg, meta }),
	};
	const shutdown = createShutdown({
		server: { close: (callback) => callback() },
		close: async () => {
			throw new Error("close failed");
		},
		timeoutMs: 500,
		exit: (code) => exits.push(code),
		logger,
	});

	await shutdown("SIGTERM");
	assert.deepEqual(exits, [1]);
	assert.ok(logs.some((entry) => entry.level === "error"));
});
