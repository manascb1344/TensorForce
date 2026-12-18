import { useCallback, useEffect, useRef, useState } from "react";

const isAbortError = (err) =>
	err?.name === "AbortError" ||
	err?.code === "ABORT_ERR" ||
	err?.kind === "abort";

const toError = (err) => {
	if (err instanceof Error) return err;
	if (typeof err === "string") return new Error(err);
	const message =
		err && typeof err === "object" && typeof err.message === "string"
			? err.message
			: String(err ?? "Request failed.");
	const error = new Error(message);
	if (err && typeof err === "object") {
		Object.assign(error, err);
	}
	return error;
};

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
				if (isAbortError(err)) return;
				if (controller.signal.aborted) return;
				setError(toError(err));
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
