const DEFAULT_INTERVAL_MS = 30000;
const WARM_TIMEOUT_MS = 8000;

export function startUpstreamWarmup({
	config = {},
	fetchImpl,
	logger,
	intervalMs = DEFAULT_INTERVAL_MS,
} = {}) {
	if (typeof fetchImpl !== "function") return () => {};
	const paperHeaders =
		config.apcaKeyId && config.apcaSecretKey
			? {
					"APCA-API-KEY-ID": config.apcaKeyId,
					"APCA-API-SECRET-KEY": config.apcaSecretKey,
			  }
			: null;
	const targets = [];
	if (paperHeaders) {
		for (let i = 0; i < 4; i += 1) {
			targets.push({
				url: "https://paper-api.alpaca.markets/v2/clock",
				init: { headers: paperHeaders },
			});
		}
		targets.push({
			url: "https://paper-api.alpaca.markets/v2/account/activities?activity_types=FILL&page_size=5&direction=desc",
			init: { headers: paperHeaders },
		});
		targets.push({
			url: "https://data.alpaca.markets/v2/stocks/SPY/bars/latest?feed=iex",
			init: { headers: paperHeaders },
		});
	}
	if (config.finnhubApiKey) {
		targets.push({
			url: "https://finnhub.io/api/v1/quote?symbol=SPY",
			init: { headers: { "X-Finnhub-Token": config.finnhubApiKey } },
		});
	}
	const onceTargets = [];
	if (config.fmpApiKey) {
		onceTargets.push({
			url: `https://financialmodelingprep.com/stable/profile?symbol=AAPL&apikey=${encodeURIComponent(
				config.fmpApiKey
			)}`,
			init: {},
		});
	}
	if (targets.length === 0 && onceTargets.length === 0) return () => {};

	const run = (list) => {
		if (list.length === 0) return;
		Promise.allSettled(
			list.map(async (target) => {
				try {
					const response = await fetchImpl(target.url, {
						method: "GET",
						...target.init,
						signal: AbortSignal.timeout(WARM_TIMEOUT_MS),
					});
					if (typeof response?.text === "function") {
						await response.text();
					}
					if (!response?.ok) {
						logger?.warn?.("Upstream warmup returned non-ok status", {
							status: response?.status,
						});
					}
				} catch {
					// Warmup is best-effort and must never affect requests.
				}
			})
		);
	};

	run(targets);
	run(onceTargets);
	const timer = setInterval(() => run(targets), intervalMs);
	if (typeof timer.unref === "function") timer.unref();
	return () => clearInterval(timer);
}
