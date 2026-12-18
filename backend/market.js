import express from "express";

const SYMBOL_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;
const QUERY_MAX_LENGTH = 64;
const DEFAULT_TIMEOUT_MS = 8000;
const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";
const FMP_BASE_URL = "https://financialmodelingprep.com/api";

const parseSymbol = (value) =>
	typeof value === "string" && SYMBOL_PATTERN.test(value) ? value : null;

const parseSearchQuery = (value) => {
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	if (trimmed.length < 1 || trimmed.length > QUERY_MAX_LENGTH) return null;
	return trimmed;
};

export function createMarketRouter({
	config = {},
	fetchImpl = fetch,
	logger,
} = {}) {
	const router = express.Router();
	const log =
		logger && typeof logger.warn === "function" ? logger : { warn() {} };
	const finnhubApiKey = String(config.finnhubApiKey || "").trim();
	const fmpApiKey = String(config.fmpApiKey || "").trim();
	const sentimentApiUrl = String(config.sentimentApiUrl || "").trim();

	const timeoutMs = () => {
		const configured = Number(config.upstreamTimeoutMs);
		return Number.isFinite(configured) && configured > 0
			? configured
			: DEFAULT_TIMEOUT_MS;
	};

	const logFailure = (req, provider, status) => {
		const meta = { requestId: req.requestId, provider };
		if (typeof status === "number") meta.status = status;
		log.warn(`${provider} request failed`, meta);
	};

	const sendUpstreamError = (req, res, provider, status) => {
		if (status === 429) {
			log.warn(`${provider} rate limited`, {
				requestId: req.requestId,
				status,
			});
			return res.status(429).json({ error: "Upstream rate limit" });
		}
		logFailure(req, provider, status);
		return res.status(502).json({ error: `${provider} request failed` });
	};

	const proxyJson = async (req, res, provider, url, init) => {
		try {
			const response = await fetchImpl(url, {
				...init,
				signal: AbortSignal.timeout(timeoutMs()),
			});
			if (!response || !response.ok) {
				return sendUpstreamError(req, res, provider, response?.status);
			}
			let data;
			try {
				data = await response.json();
			} catch {
				logFailure(req, provider, response.status);
				return res.status(502).json({ error: `${provider} request failed` });
			}
			return res.json(data);
		} catch {
			logFailure(req, provider);
			return res.status(502).json({ error: `${provider} request failed` });
		}
	};

	const requireFinnhub = (res) => {
		if (finnhubApiKey) return true;
		res.status(503).json({ error: "Finnhub is not configured" });
		return false;
	};

	const requireFmp = (res) => {
		if (fmpApiKey) return true;
		res.status(503).json({ error: "FMP is not configured" });
		return false;
	};

	router.get("/finnhub/search", async (req, res) => {
		const query = parseSearchQuery(req.query.q);
		if (!query) return res.status(400).json({ error: "Invalid query" });
		if (!requireFinnhub(res)) return undefined;
		const params = new URLSearchParams({ q: query });
		return proxyJson(
			req,
			res,
			"Finnhub",
			`${FINNHUB_BASE_URL}/search?${params.toString()}`,
			{
				method: "GET",
				headers: { "X-Finnhub-Token": finnhubApiKey },
			}
		);
	});

	router.get("/finnhub/profile", async (req, res) => {
		const symbol = parseSymbol(req.query.symbol);
		if (!symbol) return res.status(400).json({ error: "Invalid symbol" });
		if (!requireFinnhub(res)) return undefined;
		const params = new URLSearchParams({ symbol });
		return proxyJson(
			req,
			res,
			"Finnhub",
			`${FINNHUB_BASE_URL}/stock/profile2?${params.toString()}`,
			{
				method: "GET",
				headers: { "X-Finnhub-Token": finnhubApiKey },
			}
		);
	});

	router.get("/finnhub/quote", async (req, res) => {
		const symbol = parseSymbol(req.query.symbol);
		if (!symbol) return res.status(400).json({ error: "Invalid symbol" });
		if (!requireFinnhub(res)) return undefined;
		const params = new URLSearchParams({ symbol });
		return proxyJson(
			req,
			res,
			"Finnhub",
			`${FINNHUB_BASE_URL}/quote?${params.toString()}`,
			{
				method: "GET",
				headers: { "X-Finnhub-Token": finnhubApiKey },
			}
		);
	});

	router.get("/fmp/social-sentiment", async (req, res) => {
		const symbol = parseSymbol(req.query.symbol);
		if (!symbol) return res.status(400).json({ error: "Invalid symbol" });
		if (!requireFmp(res)) return undefined;
		const params = new URLSearchParams({
			symbol,
			page: "0",
			apikey: fmpApiKey,
		});
		return proxyJson(
			req,
			res,
			"FMP",
			`${FMP_BASE_URL}/v4/historical/social-sentiment?${params.toString()}`,
			{ method: "GET" }
		);
	});

	router.get("/fmp/search", async (req, res) => {
		const query = parseSearchQuery(req.query.query);
		if (!query) return res.status(400).json({ error: "Invalid query" });
		if (!requireFmp(res)) return undefined;
		const params = new URLSearchParams({
			query,
			limit: "1",
			exchange: "NYSE",
			apikey: fmpApiKey,
		});
		return proxyJson(
			req,
			res,
			"FMP",
			`${FMP_BASE_URL}/v3/search?${params.toString()}`,
			{ method: "GET" }
		);
	});

	router.post("/sentiment", async (req, res) => {
		const body =
			req.body && typeof req.body === "object" && !Array.isArray(req.body)
				? req.body
				: null;
		const symbol = parseSymbol(body?.symbol);
		if (!symbol) return res.status(400).json({ error: "Invalid symbol" });
		if (!sentimentApiUrl) {
			return res.status(503).json({ error: "Sentiment is not configured" });
		}
		try {
			const response = await fetchImpl(sentimentApiUrl, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ symbol }),
				signal: AbortSignal.timeout(timeoutMs()),
			});
			if (!response || !response.ok) {
				return sendUpstreamError(req, res, "Sentiment", response?.status);
			}
			let text;
			try {
				text = await response.text();
			} catch {
				logFailure(req, "Sentiment", response.status);
				return res.status(502).json({ error: "Sentiment request failed" });
			}
			const trimmed = typeof text === "string" ? text.trim() : "";
			const score = trimmed === "" ? Number.NaN : Number(trimmed);
			if (!Number.isFinite(score)) {
				logFailure(req, "Sentiment", response.status);
				return res.status(502).json({ error: "Sentiment request failed" });
			}
			return res.json({ symbol, score });
		} catch {
			logFailure(req, "Sentiment");
			return res.status(502).json({ error: "Sentiment request failed" });
		}
	});

	return router;
}
