import { useCallback, useEffect, useRef, useState } from "react";

export function useApi(fetcher, deps = [], { enabled = true } = {}) {
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(Boolean(enabled));
	const [error, setError] = useState(null);
	const [retryCount, setRetryCount] = useState(0);
	const fetcherRef = useRef(fetcher);

	fetcherRef.current = fetcher;

	useEffect(() => {
		if (!enabled) {
			setLoading(false);
			return undefined;
		}

		const controller = new AbortController();
		let active = true;

		setLoading(true);
		setError(null);

		Promise.resolve()
			.then(() => fetcherRef.current(controller.signal))
			.then((result) => {
				if (!active) return;
				setData(result);
			})
			.catch((err) => {
				if (!active) return;
				if (err && err.name === "AbortError") return;
				if (controller.signal.aborted) return;
				setError(err instanceof Error ? err : new Error(String(err)));
			})
			.finally(() => {
				if (active) setLoading(false);
			});

		return () => {
			active = false;
			controller.abort();
		};
	}, [...deps, enabled, retryCount]);

	const retry = useCallback(() => {
		setRetryCount((count) => count + 1);
	}, []);

	return { data, loading, error, retry, refetch: retry, setData };
}

export default useApi;
