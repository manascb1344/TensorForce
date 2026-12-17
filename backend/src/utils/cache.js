export function createCache({
	ttlMs = 30000,
	maxEntries = 200,
	now = Date.now,
	onEvent,
} = {}) {
	const enabled = Number(ttlMs) > 0;
	const limit = Math.max(1, Math.floor(Number(maxEntries) || 0));
	const store = new Map();
	const inflight = new Map();
	const counters = {
		hits: 0,
		misses: 0,
		sets: 0,
		deletes: 0,
		evictions: 0,
	};

	const notify = (event) => {
		if (typeof onEvent !== "function") return;
		try {
			onEvent(event);
		} catch {
			// Cache instrumentation must not break cache operations.
		}
	};

	const isExpired = (entry) => entry.expiresAt <= now();

	const get = (key) => {
		if (!enabled) {
			counters.misses += 1;
			notify("miss");
			return undefined;
		}
		const entry = store.get(key);
		if (!entry) {
			counters.misses += 1;
			notify("miss");
			return undefined;
		}
		if (isExpired(entry)) {
			store.delete(key);
			counters.misses += 1;
			notify("miss");
			return undefined;
		}
		store.delete(key);
		store.set(key, entry);
		counters.hits += 1;
		notify("hit");
		return entry.value;
	};

	const has = (key) => {
		if (!enabled) return false;
		const entry = store.get(key);
		if (!entry) return false;
		if (isExpired(entry)) {
			store.delete(key);
			return false;
		}
		return true;
	};

	const set = (key, value) => {
		if (!enabled) return false;
		const entry = { value, expiresAt: now() + Number(ttlMs) };
		store.delete(key);
		store.set(key, entry);
		counters.sets += 1;
		while (store.size > limit) {
			const oldest = store.keys().next().value;
			store.delete(oldest);
			counters.evictions += 1;
			notify("evict");
		}
		notify("set");
		return true;
	};

	const deleteEntry = (key) => {
		const existed = store.delete(key);
		if (existed) counters.deletes += 1;
		return existed;
	};

	const clear = () => {
		store.clear();
	};

	const getOrLoad = async (key, loader) => {
		if (!enabled) {
			return loader();
		}
		const cached = get(key);
		if (cached !== undefined) return cached;
		const pending = inflight.get(key);
		if (pending) return pending;

		const promise = Promise.resolve()
			.then(() => loader())
			.then((value) => {
				set(key, value);
				return value;
			});
		inflight.set(key, promise);
		promise.then(
			() => {
				if (inflight.get(key) === promise) inflight.delete(key);
			},
			() => {
				if (inflight.get(key) === promise) inflight.delete(key);
			}
		);
		return promise;
	};

	const stats = () => ({
		enabled,
		ttlMs: Number(ttlMs),
		maxEntries: limit,
		size: store.size,
		hits: counters.hits,
		misses: counters.misses,
		sets: counters.sets,
		deletes: counters.deletes,
		evictions: counters.evictions,
	});

	return {
		get,
		has,
		set,
		delete: deleteEntry,
		clear,
		getOrLoad,
		stats,
	};
}
