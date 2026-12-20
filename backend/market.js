import express from "express";
import Sentiment from "sentiment";
import { createCache } from "./src/utils/cache.js";
import { pooledFetch } from "./http.js";

const SYMBOL_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;
const QUERY_MAX_LENGTH = 64;
const DEFAULT_TIMEOUT_MS = 8000;
const FINNHUB_BASE_URL = "https://finnhub.io/api/v1";
const FMP_BASE_URL = "https://financialmodelingprep.com/stable";
const SENTIMENT_ARTICLE_LIMIT = 50;
const SENTIMENT_LOOKBACK_DAYS = 14;
const SENTIMENT_CACHE_TTL_MS = 60000;
const SENTIMENT_CACHE_MAX_ENTRIES = 200;
const SENTIMENT_RECENCY_HALF_LIFE_DAYS = 7;
const SENTIMENT_THRESHOLDS = { bearish: 0.4, bullish: 0.6 };

export const sentimentLabel = (score) => {
	if (typeof score !== "number" || !Number.isFinite(score)) {
		return "Unavailable";
	}
	if (score >= SENTIMENT_THRESHOLDS.bullish) return "Positive";
	if (score >= SENTIMENT_THRESHOLDS.bearish) return "Neutral";
	return "Negative";
};

const FINANCIAL_SENTIMENT_LEXICON = {
	surge: 3,
	surges: 3,
	surged: 3,
	surging: 3,
	soar: 3,
	soars: 3,
	soared: 3,
	soaring: 3,
	rally: 2,
	rallies: 2,
	rallied: 2,
	rallying: 2,
	jump: 2,
	jumps: 2,
	jumped: 2,
	gain: 2,
	gains: 2,
	gained: 2,
	rise: 1,
	rises: 1,
	rose: 1,
	climb: 2,
	climbs: 2,
	climbed: 2,
	beat: 2,
	beats: 3,
	exceed: 2,
	exceeds: 2,
	exceeded: 2,
	upgrade: 3,
	upgrades: 3,
	upgraded: 3,
	strong: 2,
	stronger: 2,
	strongest: 2,
	growth: 2,
	profit: 2,
	profits: 2,
	upbeat: 2,
	optimism: 2,
	optimistic: 2,
	bullish: 3,
	outperform: 2,
	outperforms: 2,
	outperformed: 2,
	rebound: 2,
	rebounds: 2,
	rebounded: 2,
	record: 1,
	plunge: -3,
	plunges: -3,
	plunged: -3,
	plunging: -3,
	plummet: -4,
	plummets: -4,
	plummeted: -4,
	slump: -3,
	slumps: -3,
	slumped: -3,
	fall: -2,
	falls: -2,
	fell: -2,
	falling: -2,
	drop: -2,
	drops: -3,
	dropped: -2,
	sink: -2,
	sinks: -3,
	sank: -2,
	tumble: -3,
	tumbles: -3,
	tumbled: -3,
	slide: -2,
	slides: -2,
	slid: -2,
	loss: -2,
	losses: -3,
	miss: -2,
	misses: -3,
	missed: -2,
	downgrade: -3,
	downgrades: -3,
	downgraded: -3,
	weak: -2,
	weaker: -2,
	weakness: -2,
	decline: -2,
	declines: -2,
	declined: -2,
	selloff: -3,
	crash: -4,
	crashes: -4,
	crashed: -4,
	bearish: -3,
	underperform: -2,
	underperforms: -2,
	cut: -1,
	cuts: -2,
	cutting: -2,
	warning: -2,
	warn: -2,
	warns: -2,
	warned: -2,
	layoff: -3,
	layoffs: -3,
	bankruptcy: -4,
	lawsuit: -2,
	probe: -2,
	concern: -2,
	concerns: -2,
	fear: -2,
	fears: -2,
	slashes: -2,
};

const parseSymbol = (value) =>
	typeof value === "string" && SYMBOL_PATTERN.test(value) ? value : null;

const parseSearchQuery = (value) => {
	if (typeof value !== "string") return null;
	const trimmed = value.trim();
	if (trimmed.length < 1 || trimmed.length > QUERY_MAX_LENGTH) return null;
	return trimmed;
};

const FMP_ERROR_FIELDS = ["Error Message", "Error"];

const isFmpErrorPayload = (body) => {
	if (Array.isArray(body)) return body.some(isFmpErrorPayload);
	if (!body || typeof body !== "object") return false;
	return FMP_ERROR_FIELDS.some((field) => {
		const value = body[field];
		return typeof value === "string" && value.trim().length > 0;
	});
};

const buildCacheKey = (provider, url) => {
	const parsed = new URL(url);
	const entries = [...parsed.searchParams.entries()]
		.filter(([name]) => name.toLowerCase() !== "apikey")
		.sort(([leftName, leftValue], [rightName, rightValue]) =>
			leftName === rightName
				? leftValue.localeCompare(rightValue)
				: leftName.localeCompare(rightName)
		);
	const query = new URLSearchParams(entries).toString();
	return `${provider.toLowerCase()}:${parsed.pathname}?${query}`;
};

const toIsoDate = (date) => date.toISOString().slice(0, 10);

const sentimentWindow = (now = new Date()) => {
	const to = new Date(now);
	const from = new Date(
		now.getTime() - SENTIMENT_LOOKBACK_DAYS * 24 * 60 * 60 * 1000
	);
	return { from: toIsoDate(from), to: toIsoDate(to) };
};

const normalizeComparative = (comparative) => {
	const clamped = Math.min(1, Math.max(-1, comparative));
	return (clamped + 1) / 2;
};

const normalizeHeadline = (headline) =>
	String(headline || "")
		.toLowerCase()
		.replace(/\s+/g, " ")
		.trim();

const articleTimestampMs = (article) => {
	const raw = Number(article?.datetime);
	if (!Number.isFinite(raw) || raw <= 0) return null;
	return raw > 1e12 ? raw : raw * 1000;
};

const recencyWeight = (timestampMs, nowMs) => {
	if (timestampMs === null) return 0.5;
	const ageDays = Math.max(0, (nowMs - timestampMs) / (24 * 60 * 60 * 1000));
	return 0.5 ** (ageDays / SENTIMENT_RECENCY_HALF_LIFE_DAYS);
};

export const summarizeSentimentArticles = (
	articles,
	analyzer = new Sentiment(),
	extras = FINANCIAL_SENTIMENT_LEXICON,
	nowMs = Date.now()
) => {
	if (!Array.isArray(articles)) return null;
	const sorted = articles
		.filter(
			(article) =>
				article &&
				typeof article === "object" &&
				typeof article.headline === "string" &&
				article.headline.trim().length > 0
		)
		.sort(
			(left, right) =>
				(Number(right.datetime) || 0) - (Number(left.datetime) || 0)
		);

	const seen = new Set();
	const unique = [];
	for (const article of sorted) {
		const key = normalizeHeadline(article.headline);
		if (!key || seen.has(key)) continue;
		seen.add(key);
		unique.push(article);
		if (unique.length >= SENTIMENT_ARTICLE_LIMIT) break;
	}
	if (unique.length === 0) {
		return {
			score: null,
			label: sentimentLabel(null),
			articleCount: 0,
			analyzedCount: 0,
		};
	}

	let weightedTotal = 0;
	let totalWeight = 0;
	let counted = 0;
	for (const article of unique) {
		const text = [article.headline, article.summary]
			.filter(
				(part) => typeof part === "string" && part.trim().length > 0
			)
			.join(". ");
		if (!text) continue;
		const result = analyzer.analyze(text, { extras });
		if (!Number.isFinite(result.comparative)) continue;
		const weight = recencyWeight(
			articleTimestampMs(article),
			Number.isFinite(nowMs) ? nowMs : Date.now()
		);
		weightedTotal += normalizeComparative(result.comparative) * weight;
		totalWeight += weight;
		counted += 1;
	}
	if (counted === 0 || totalWeight <= 0) {
		return {
			score: null,
			label: sentimentLabel(null),
			articleCount: unique.length,
			analyzedCount: 0,
		};
	}
	const score = Math.round((weightedTotal / totalWeight) * 1e6) / 1e6;
	return {
		score,
		label: sentimentLabel(score),
		articleCount: unique.length,
		analyzedCount: counted,
	};
};

export const scoreSentimentArticles = (
	articles,
	analyzer = new Sentiment(),
	extras = FINANCIAL_SENTIMENT_LEXICON,
	nowMs = Date.now()
) => {
	const summary = summarizeSentimentArticles(
		articles,
		analyzer,
		extras,
		nowMs
	);
	return summary ? summary.score : null;
};

export function createSentimentService({
	config = {},
	fetchImpl = pooledFetch,
	logger,
	now = Date.now,
} = {}) {
	const log =
		logger && typeof logger.warn === "function" ? logger : { warn() {} };
	const finnhubApiKey = String(config.finnhubApiKey || "").trim();
	const sentimentAnalyzer = new Sentiment();
	const currentTimeMs = () => {
		const value = typeof now === "function" ? now() : Date.now();
		return Number.isFinite(Number(value)) ? Number(value) : Date.now();
	};
	const sentimentCache = createCache({
		ttlMs: SENTIMENT_CACHE_TTL_MS,
		maxEntries: SENTIMENT_CACHE_MAX_ENTRIES,
	});
	const timeoutMs = () => {
		const configured = Number(config.upstreamTimeoutMs);
		return Number.isFinite(configured) && configured > 0
			? configured
			: DEFAULT_TIMEOUT_MS;
	};

	const getSentiment = async (symbol) => {
		if (!finnhubApiKey) {
			const error = new Error("Finnhub is not configured");
			error.statusCode = 503;
			error.publicMessage = "Finnhub is not configured";
			throw error;
		}
		try {
			return await sentimentCache.getOrLoad(symbol, async () => {
				const { from, to } = sentimentWindow();
				const params = new URLSearchParams({ symbol, from, to });
				const response = await fetchImpl(
					`${FINNHUB_BASE_URL}/company-news?${params.toString()}`,
					{
						method: "GET",
						headers: { "X-Finnhub-Token": finnhubApiKey },
						signal: AbortSignal.timeout(timeoutMs()),
					}
				);
				if (!response || !response.ok) {
					const error = new Error("Sentiment upstream failed");
					error.upstreamStatus = response?.status;
					throw error;
				}
				let articles;
				try {
					articles = await response.json();
				} catch {
					throw new Error("Sentiment upstream malformed");
				}
				const summary = summarizeSentimentArticles(
					articles,
					sentimentAnalyzer,
					FINANCIAL_SENTIMENT_LEXICON,
					currentTimeMs()
				);
				if (summary === null) {
					throw new Error("Sentiment upstream malformed");
				}
				return {
					...summary,
					asOf: new Date(currentTimeMs()).toISOString(),
				};
			});
		} catch (error) {
			if (error?.statusCode) throw error;
			const status = error?.upstreamStatus;
			if (status === 429) {
				const rateError = new Error("Upstream rate limit");
				rateError.statusCode = 429;
				rateError.upstreamStatus = status;
				rateError.publicMessage = "Upstream rate limit";
				throw rateError;
			}
			log.warn("Finnhub request failed", {
				provider: "Finnhub",
				status: typeof status === "number" ? status : undefined,
			});
			const wrapped = new Error("Sentiment request failed");
			wrapped.statusCode = 502;
			wrapped.upstreamStatus =
				typeof status === "number" ? status : undefined;
			wrapped.publicMessage = "Sentiment request failed";
			throw wrapped;
		}
	};

	return { getSentiment };
}

export function createMarketRouter({
	config = {},
	fetchImpl = pooledFetch,
	logger,
	sentimentService,
	now,
} = {}) {
	const router = express.Router();
	const log =
		logger && typeof logger.warn === "function" ? logger : { warn() {} };
	const finnhubApiKey = String(config.finnhubApiKey || "").trim();
	const fmpApiKey = String(config.fmpApiKey || "").trim();
	const marketCache = createCache({
		ttlMs: config.marketCacheTtlMs,
		maxEntries: config.cacheMaxEntries || 200,
		now,
	});
	const sentiment =
		sentimentService ||
		createSentimentService({ config, fetchImpl, logger: log, now });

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

	const fetchUpstreamData = async (
		req,
		res,
		provider,
		url,
		init
	) => {
		const cacheKey = buildCacheKey(provider, url);
		const cached = marketCache.get(cacheKey);
		if (cached !== undefined) {
			return { ok: true, data: cached, cacheHit: true };
		}
		try {
			const response = await fetchImpl(url, {
				...init,
				signal: AbortSignal.timeout(timeoutMs()),
			});
			if (!response || !response.ok) {
				sendUpstreamError(req, res, provider, response?.status);
				return { ok: false, cacheHit: false };
			}
			let data;
			try {
				data = await response.json();
			} catch {
				logFailure(req, provider, response.status);
				res.status(502).json({
					error: `${provider} request failed`,
				});
				return { ok: false, cacheHit: false };
			}
			if (provider === "FMP" && isFmpErrorPayload(data)) {
				logFailure(req, provider, response.status);
				res.status(502).json({ error: "FMP request failed" });
				return { ok: false, cacheHit: false };
			}
			marketCache.set(cacheKey, data);
			return { ok: true, data, cacheHit: false };
		} catch {
			logFailure(req, provider);
			res.status(502).json({ error: `${provider} request failed` });
			return { ok: false, cacheHit: false };
		}
	};

	const proxyJson = async (req, res, provider, url, init) => {
		res.setHeader("X-Cache", "MISS");
		const result = await fetchUpstreamData(
			req,
			res,
			provider,
			url,
			init
		);
		if (!result.ok) return undefined;
		if (result.cacheHit) res.setHeader("X-Cache", "HIT");
		return res.json(result.data);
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

	router.get("/fmp/search", async (req, res) => {
		const query = parseSearchQuery(req.query.query);
		if (!query) return res.status(400).json({ error: "Invalid query" });
		if (!requireFmp(res)) return undefined;
		res.setHeader("X-Cache", "MISS");

		const symbolParams = new URLSearchParams({
			query,
			limit: "1",
			apikey: fmpApiKey,
		});
		const symbolResult = await fetchUpstreamData(
			req,
			res,
			"FMP",
			`${FMP_BASE_URL}/search-symbol?${symbolParams.toString()}`,
			{ method: "GET" }
		);
		if (!symbolResult.ok) return undefined;
		const symbolMatches = Array.isArray(symbolResult.data)
			? symbolResult.data
			: [];
		if (symbolMatches.length > 0) {
			if (symbolResult.cacheHit) res.setHeader("X-Cache", "HIT");
			return res.json(symbolMatches.slice(0, 1));
		}

		const nameParams = new URLSearchParams({
			query,
			limit: "10",
			apikey: fmpApiKey,
		});
		const nameResult = await fetchUpstreamData(
			req,
			res,
			"FMP",
			`${FMP_BASE_URL}/search-name?${nameParams.toString()}`,
			{ method: "GET" }
		);
		if (!nameResult.ok) return undefined;
		const nameMatches = Array.isArray(nameResult.data)
			? nameResult.data
			: [];
		const usdMatches = nameMatches.filter(
			(item) =>
				item &&
				typeof item === "object" &&
				String(item.currency || "").toUpperCase() === "USD"
		);
		const matches = usdMatches.length > 0 ? usdMatches : nameMatches;
		if (symbolResult.cacheHit && nameResult.cacheHit) {
			res.setHeader("X-Cache", "HIT");
		}
		return res.json(matches.slice(0, 1));
	});

	router.post("/sentiment", async (req, res) => {
		const body =
			req.body && typeof req.body === "object" && !Array.isArray(req.body)
				? req.body
				: null;
		const symbol = parseSymbol(body?.symbol);
		if (!symbol) return res.status(400).json({ error: "Invalid symbol" });
		if (!requireFinnhub(res)) return undefined;
		try {
			const summary = await sentiment.getSentiment(symbol);
			return res.json({ symbol, ...summary });
		} catch (error) {
			const statusCode = Number(error?.statusCode) || 502;
			if (statusCode === 429) {
				log.warn("Finnhub rate limited", {
					requestId: req.requestId,
					status: 429,
				});
			} else if (statusCode >= 500) {
				logFailure(
					req,
					"Finnhub",
					typeof error?.upstreamStatus === "number"
						? error.upstreamStatus
						: undefined
				);
			}
			return res.status(statusCode).json({
				error: error?.publicMessage || "Sentiment request failed",
			});
		}
	});

	return router;
}
