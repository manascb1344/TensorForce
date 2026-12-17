import test from "node:test";
import assert from "node:assert/strict";
import { createMetrics } from "../src/utils/metrics.js";

test("metrics counts requests by method, route pattern and status", () => {
	const metrics = createMetrics();
	metrics.recordRequest({ method: "GET", route: "/health", status: 200, durationMs: 3 });
	metrics.recordRequest({ method: "GET", route: "/health", status: 200, durationMs: 15 });
	metrics.recordRequest({ method: "POST", route: "/api/updateKeys", status: 400, durationMs: 70 });

	const snapshot = metrics.snapshot();
	assert.equal(snapshot.requestsTotal, 3);
	const health = snapshot.requests.find(
		(entry) => entry.method === "GET" && entry.route === "/health" && entry.status === "200"
	);
	assert.equal(health.count, 2);
	assert.equal(snapshot.duration.count, 3);
	assert.equal(snapshot.duration.buckets.at(-1).le, "+Inf");
	assert.equal(snapshot.duration.buckets.at(-1).count, 3);
	const le5 = snapshot.duration.buckets.find((bucket) => bucket.le === 5);
	assert.equal(le5.count, 1);
	const le10 = snapshot.duration.buckets.find((bucket) => bucket.le === 10);
	assert.equal(le10.count, 1);
});

test("metrics records cache operations and renders Prometheus text", () => {
	const metrics = createMetrics();
	metrics.recordRequest({ method: "GET", route: "/api/fetchModelDetails", status: 200, durationMs: 12 });
	metrics.incCache("models", "hit");
	metrics.incCache("models", "miss");
	metrics.incCache("news", "set");
	metrics.incCache("models", "evict");

	const text = metrics.renderPrometheus();
	assert.ok(text.includes("# TYPE tensorforce_http_requests_total counter"));
	assert.ok(text.includes("# TYPE tensorforce_http_request_duration_ms histogram"));
	assert.ok(
		text.includes(
			'tensorforce_http_requests_total{method="GET",route="/api/fetchModelDetails",status="200"} 1'
		)
	);
	assert.ok(text.includes('tensorforce_http_request_duration_ms_bucket{method="GET",route="/api/fetchModelDetails",le="+Inf"} 1'));
	assert.ok(text.includes('tensorforce_cache_operations_total{cache="models",operation="hit"} 1'));
	assert.ok(text.includes('tensorforce_cache_operations_total{cache="news",operation="set"} 1'));
	assert.ok(text.endsWith("\n"));

	const snapshot = metrics.snapshot();
	assert.equal(snapshot.cache.hit, 1);
	assert.equal(snapshot.cache.miss, 1);
	assert.equal(snapshot.cache.set, 1);
	assert.equal(snapshot.cache.evict, 1);
});

test("metrics labels reject PII-like route content and never include secret values", () => {
	const metrics = createMetrics();
	const sentinel = "secret-token-123";
	metrics.recordRequest({
		method: "GET",
		route: "/api/keys/:email",
		status: 200,
		durationMs: 1,
		body: sentinel,
	});
	const text = metrics.renderPrometheus();
	assert.equal(text.includes(sentinel), false);
	assert.equal(text.includes("@"), false);
	assert.equal(text.includes("email="), false);
	assert.ok(text.includes('route="/api/keys/:email"'));
});
