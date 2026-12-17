const DURATION_BUCKETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, Infinity];
const ALLOWED_METHODS = new Set([
	"GET",
	"POST",
	"PUT",
	"PATCH",
	"DELETE",
	"OPTIONS",
	"HEAD",
]);
const CACHE_OPERATIONS = new Set(["hit", "miss", "set", "evict"]);
const DEFAULT_CACHE_NAME = "other";
const ALLOWED_CACHE_NAMES = new Set(["models", "news"]);

const normalizeMethod = (method) => {
	const upper = String(method || "").toUpperCase();
	return ALLOWED_METHODS.has(upper) ? upper : "OTHER";
};

const normalizeRoute = (route) => {
	if (typeof route !== "string" || route.length === 0) return "unmatched";
	return route.replace(/[\r\n]/g, "").slice(0, 200);
};

const normalizeStatus = (status) => {
	const num = Number(status);
	return Number.isInteger(num) && num >= 100 && num <= 599 ? String(num) : "0";
};

const normalizeCacheName = (name) =>
	ALLOWED_CACHE_NAMES.has(String(name)) ? String(name) : DEFAULT_CACHE_NAME;

const escapeLabel = (value) =>
	String(value)
		.replace(/\\/g, "\\\\")
		.replace(/"/g, '\\"')
		.replace(/\n/g, "\\n");

const labels = (pairs) =>
	`{${pairs.map(([key, value]) => `${key}="${escapeLabel(value)}"`).join(",")}}`;

export function createMetrics() {
	const requestCounts = new Map();
	const durationHistograms = new Map();
	const cacheCounters = new Map();

	const recordRequest = ({
		method,
		route,
		status,
		durationMs = 0,
	} = {}) => {
		const safeMethod = normalizeMethod(method);
		const safeRoute = normalizeRoute(route);
		const safeStatus = normalizeStatus(status);
		const safeDuration =
			Number.isFinite(Number(durationMs)) && Number(durationMs) >= 0
				? Number(durationMs)
				: 0;

		const requestKey = `${safeMethod}|${safeRoute}|${safeStatus}`;
		const existing = requestCounts.get(requestKey);
		if (existing) {
			existing.count += 1;
		} else {
			requestCounts.set(requestKey, {
				method: safeMethod,
				route: safeRoute,
				status: safeStatus,
				count: 1,
			});
		}

		const histogramKey = `${safeMethod}|${safeRoute}`;
		let histogram = durationHistograms.get(histogramKey);
		if (!histogram) {
			histogram = {
				method: safeMethod,
				route: safeRoute,
				count: 0,
				sum: 0,
				buckets: DURATION_BUCKETS.map(() => 0),
			};
			durationHistograms.set(histogramKey, histogram);
		}
		histogram.count += 1;
		histogram.sum += safeDuration;
		for (let i = 0; i < DURATION_BUCKETS.length; i += 1) {
			if (safeDuration <= DURATION_BUCKETS[i]) {
				histogram.buckets[i] += 1;
			}
		}
	};

	const incCache = (cacheName, operation) => {
		const safeName = normalizeCacheName(cacheName);
		const op = String(operation).toLowerCase();
		const safeOperation = CACHE_OPERATIONS.has(op) ? op : null;
		if (!safeOperation) return;
		const key = `${safeName}|${safeOperation}`;
		cacheCounters.set(key, (cacheCounters.get(key) || 0) + 1);
	};

	const snapshot = () => {
		const requests = [...requestCounts.values()].map((entry) => ({ ...entry }));
		const durationByRoute = [...durationHistograms.values()].map((entry) => ({
			method: entry.method,
			route: entry.route,
			count: entry.count,
			sum: entry.sum,
			buckets: entry.buckets.map((count, index) => ({
				le: DURATION_BUCKETS[index] === Infinity ? "+Inf" : DURATION_BUCKETS[index],
				count,
			})),
		}));
		const aggregateBuckets = DURATION_BUCKETS.map((le, index) => ({
			le: le === Infinity ? "+Inf" : le,
			count: [...durationHistograms.values()].reduce(
				(total, entry) => total + entry.buckets[index],
				0
			),
		}));
		const cache = { hit: 0, miss: 0, set: 0, evict: 0 };
		const cacheByKey = [];
		for (const [key, count] of cacheCounters.entries()) {
			const [name, operation] = key.split("|");
			cache[operation] += count;
			cacheByKey.push({ cache: name, operation, count });
		}
		return {
			requests,
			requestsTotal: requests.reduce((total, entry) => total + entry.count, 0),
			duration: {
				count: [...durationHistograms.values()].reduce(
					(total, entry) => total + entry.count,
					0
				),
				sum: [...durationHistograms.values()].reduce(
					(total, entry) => total + entry.sum,
					0
				),
				buckets: aggregateBuckets,
			},
			durationByRoute,
			cache,
			cacheByKey,
		};
	};

	const renderPrometheus = () => {
		const lines = [];
		lines.push("# HELP tensorforce_http_requests_total Total HTTP requests");
		lines.push("# TYPE tensorforce_http_requests_total counter");
		for (const entry of requestCounts.values()) {
			lines.push(
				`tensorforce_http_requests_total${labels([
					["method", entry.method],
					["route", entry.route],
					["status", entry.status],
				])} ${entry.count}`
			);
		}

		lines.push(
			"# HELP tensorforce_http_request_duration_ms HTTP request duration in milliseconds"
		);
		lines.push("# TYPE tensorforce_http_request_duration_ms histogram");
		for (const entry of durationHistograms.values()) {
			for (let i = 0; i < DURATION_BUCKETS.length; i += 1) {
				const le = DURATION_BUCKETS[i] === Infinity ? "+Inf" : String(DURATION_BUCKETS[i]);
				lines.push(
					`tensorforce_http_request_duration_ms_bucket${labels([
						["method", entry.method],
						["route", entry.route],
						["le", le],
					])} ${entry.buckets[i]}`
				);
			}
			const routeLabels = labels([
				["method", entry.method],
				["route", entry.route],
			]);
			lines.push(
				`tensorforce_http_request_duration_ms_sum${routeLabels} ${entry.sum}`
			);
			lines.push(
				`tensorforce_http_request_duration_ms_count${routeLabels} ${entry.count}`
			);
		}

		lines.push("# HELP tensorforce_cache_operations_total Cache operations");
		lines.push("# TYPE tensorforce_cache_operations_total counter");
		for (const [key, count] of cacheCounters.entries()) {
			const [name, operation] = key.split("|");
			lines.push(
				`tensorforce_cache_operations_total${labels([
					["cache", name],
					["operation", operation],
				])} ${count}`
			);
		}
		return `${lines.join("\n")}\n`;
	};

	return {
		recordRequest,
		incCache,
		snapshot,
		renderPrometheus,
	};
}
