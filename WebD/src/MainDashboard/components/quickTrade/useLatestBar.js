import { useEffect, useState } from "react";
import * as api from "../../../lib/api";

export function useLatestBar(trimmedSymbol) {
	const [bar, setBar] = useState(null);
	const [barLoading, setBarLoading] = useState(false);
	const [barError, setBarError] = useState(null);

	useEffect(() => {
		if (!trimmedSymbol) {
			setBar(null);
			setBarLoading(false);
			setBarError(null);
			return undefined;
		}
		const controller = new AbortController();
		let active = true;
		setBarLoading(true);
		setBarError(null);
		api
			.getLatestBar(trimmedSymbol, controller.signal)
			.then((result) => {
				if (!active) return;
				setBar(result?.bars?.[trimmedSymbol] ?? result?.bar ?? null);
				setBarError(null);
			})
			.catch((error) => {
				if (!active) return;
				if (
					error?.name === "AbortError" ||
					controller.signal.aborted
				) {
					return;
				}
				setBar(null);
				setBarError(
					typeof error?.message === "string" && error.message.trim()
						? error.message.trim()
						: "Could not load latest price."
				);
			})
			.finally(() => {
				if (active) setBarLoading(false);
			});
		return () => {
			active = false;
			controller.abort();
		};
	}, [trimmedSymbol]);

	return { bar, barLoading, barError };
}
