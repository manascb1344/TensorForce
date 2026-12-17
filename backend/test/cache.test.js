import test from "node:test";
import assert from "node:assert/strict";
import { createCache } from "../src/utils/cache.js";

test("cache stores values and reports hits/misses", () => {
	const cache = createCache({ ttlMs: 1000 });
	assert.equal(cache.get("missing"), undefined);
	cache.set("a", 1);
	assert.equal(cache.get("a"), 1);
	assert.equal(cache.has("a"), true);
	const stats = cache.stats();
	assert.equal(stats.hits, 1);
	assert.equal(stats.misses, 1);
	assert.equal(stats.sets, 1);
	assert.equal(stats.size, 1);
});

test("cache expires entries based on injected clock", () => {
	let time = 1000;
	const cache = createCache({ ttlMs: 500, now: () => time });
	cache.set("a", "value");
	assert.equal(cache.get("a"), "value");
	time = 1499;
	assert.equal(cache.get("a"), "value");
	time = 1500;
	assert.equal(cache.get("a"), undefined);
	assert.equal(cache.stats().size, 0);
});

test("cache evicts oldest entry when over maxEntries", () => {
	const cache = createCache({ ttlMs: 1000, maxEntries: 2 });
	cache.set("a", 1);
	cache.set("b", 2);
	cache.get("a");
	cache.set("c", 3);
	assert.equal(cache.get("a"), 1);
	assert.equal(cache.get("b"), undefined);
	assert.equal(cache.get("c"), 3);
	assert.equal(cache.stats().evictions, 1);
});

test("getOrLoad invokes loader once for concurrent callers", async () => {
	const cache = createCache({ ttlMs: 1000 });
	let calls = 0;
	let release;
	const gate = new Promise((resolve) => {
		release = resolve;
	});
	const loader = async () => {
		calls += 1;
		await gate;
		return { value: 42 };
	};
	const p1 = cache.getOrLoad("key", loader);
	const p2 = cache.getOrLoad("key", loader);
	release();
	const [r1, r2] = await Promise.all([p1, p2]);
	assert.equal(calls, 1);
	assert.deepEqual(r1, { value: 42 });
	assert.deepEqual(r2, { value: 42 });
	assert.equal(await cache.getOrLoad("key", loader), r1);
	assert.equal(calls, 1);
});

test("getOrLoad does not cache loader errors and propagates them", async () => {
	const cache = createCache({ ttlMs: 1000 });
	let calls = 0;
	const failing = async () => {
		calls += 1;
		throw new Error("boom");
	};
	await assert.rejects(() => cache.getOrLoad("key", failing), /boom/);
	assert.equal(cache.get("key"), undefined);
	await assert.rejects(() => cache.getOrLoad("key", failing), /boom/);
	assert.equal(calls, 2);
});

test("ttlMs <= 0 disables caching, delete and clear work", async () => {
	const disabled = createCache({ ttlMs: 0 });
	disabled.set("a", 1);
	assert.equal(disabled.get("a"), undefined);
	let calls = 0;
	const loader = async () => {
		calls += 1;
		return calls;
	};
	assert.equal(await disabled.getOrLoad("a", loader), 1);
	assert.equal(await disabled.getOrLoad("a", loader), 2);
	assert.equal(calls, 2);

	const cache = createCache({ ttlMs: 1000 });
	cache.set("a", 1);
	assert.equal(cache.delete("a"), true);
	assert.equal(cache.get("a"), undefined);
	cache.set("b", 2);
	cache.clear();
	assert.equal(cache.stats().size, 0);
});
