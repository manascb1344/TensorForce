export const DEFAULT_SENTIMENT_SYMBOLS = [
	"AAPL",
	"TSLA",
	"GOOGL",
	"MSFT",
	"AMZN",
	"GME",
	"META",
	"NFLX",
	"NVDA",
	"NKE",
];

export const DEFAULT_SENTIMENT_THRESHOLDS = Object.freeze({
	bearish: 0.4,
	bullish: 0.6,
});

const STORAGE_KEY = "tensorforce.sentiment.preferences";
const SYMBOL_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;

const sanitizeSymbols = (value) => {
	if (!Array.isArray(value)) return null;
	const cleaned = value
		.map((symbol) => String(symbol ?? "").trim().toUpperCase())
		.filter((symbol) => SYMBOL_PATTERN.test(symbol));
	const unique = Array.from(new Set(cleaned));
	return unique.length > 0 ? unique : null;
};

export const normalizeSentimentThresholds = (value) => {
	const bearish = Number(value?.bearish);
	const bullish = Number(value?.bullish);
	if (
		Number.isFinite(bearish) &&
		Number.isFinite(bullish) &&
		bearish >= 0 &&
		bullish <= 1 &&
		bearish < bullish
	) {
		return { bearish, bullish };
	}
	return { ...DEFAULT_SENTIMENT_THRESHOLDS };
};

export const sentimentLabel = (score, thresholds = DEFAULT_SENTIMENT_THRESHOLDS) => {
	if (typeof score !== "number" || !Number.isFinite(score)) {
		return "Unavailable";
	}
	const normalized = normalizeSentimentThresholds(thresholds);
	if (score >= normalized.bullish) return "Positive";
	if (score >= normalized.bearish) return "Neutral";
	return "Negative";
};

export const defaultSentimentPreferences = () => ({
	symbols: [...DEFAULT_SENTIMENT_SYMBOLS],
	dashboardSymbol: "SPY",
	thresholds: { ...DEFAULT_SENTIMENT_THRESHOLDS },
});

export const loadSentimentPreferences = () => {
	const fallback = defaultSentimentPreferences();
	if (typeof window === "undefined" || !window.localStorage) return fallback;
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return fallback;
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return fallback;
		const symbols = sanitizeSymbols(parsed.symbols) || fallback.symbols;
		const requestedSymbol =
			typeof parsed.dashboardSymbol === "string"
				? parsed.dashboardSymbol.trim().toUpperCase()
				: "";
		const dashboardSymbol = SYMBOL_PATTERN.test(requestedSymbol)
			? requestedSymbol
			: fallback.dashboardSymbol;
		return {
			symbols,
			dashboardSymbol,
			thresholds: normalizeSentimentThresholds(parsed.thresholds),
		};
	} catch {
		return fallback;
	}
};

export const saveSentimentPreferences = (preferences) => {
	if (typeof window === "undefined" || !window.localStorage) return;
	try {
		window.localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				symbols: sanitizeSymbols(preferences?.symbols) || DEFAULT_SENTIMENT_SYMBOLS,
				dashboardSymbol: String(preferences?.dashboardSymbol || "SPY")
					.trim()
					.toUpperCase(),
				thresholds: normalizeSentimentThresholds(preferences?.thresholds),
			})
		);
	} catch {
		// Storage can be unavailable in private browsing; preferences remain in state.
	}
};

export const sentimentAlerts = (rows, thresholds = DEFAULT_SENTIMENT_THRESHOLDS) => {
	const normalized = normalizeSentimentThresholds(thresholds);
	if (!Array.isArray(rows)) return [];
	return rows.filter(
		(row) =>
			row &&
			!row.error &&
			typeof row.score === "number" &&
			Number.isFinite(row.score) &&
			(row.score >= normalized.bullish || row.score < normalized.bearish)
	);
};
