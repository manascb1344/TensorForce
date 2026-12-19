import express from "express";
import { getIdentity, sendUnauthorized } from "./auth.js";
import { pooledFetch } from "./http.js";

const SYMBOL_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;
const ORDER_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;
const PAGE_TOKEN_PATTERN = /^[A-Za-z0-9._-]{1,256}$/;
const PERIOD_PATTERN = /^[0-9]+(D|W|M|A|Y)$/;
const TIMEFRAME_PATTERN = /^[0-9]+(Min|H|D)$/;
const ACTIVITY_TYPE_PATTERN = /^[A-Z_]+(?:,[A-Z_]+)*$/;

const ORDER_SIDES = new Set(["buy", "sell"]);
const ORDER_TYPES = new Set(["market", "limit", "stop", "stop_limit"]);
const TIME_IN_FORCE_VALUES = new Set(["day", "gtc", "opg", "cls", "ioc", "fok"]);
const ORDER_STATUSES = new Set(["open", "closed", "all"]);
const DIRECTIONS = new Set(["asc", "desc"]);
const ORDER_FIELDS = new Set([
	"symbol",
	"side",
	"type",
	"time_in_force",
	"qty",
	"notional",
	"limit_price",
	"stop_price",
]);

const isPositiveFinite = (value) =>
	typeof value === "number" && Number.isFinite(value) && value > 0;

const isValidDateString = (value) =>
	typeof value === "string" &&
	value.trim().length > 0 &&
	!Number.isNaN(Date.parse(value));

const parseLimit = (value, min, max) => {
	const raw = String(value);
	if (!/^\d+$/.test(raw)) return null;
	const parsed = Number(raw);
	if (!Number.isInteger(parsed) || parsed < min || parsed > max) return null;
	return parsed;
};

export function createAlpacaRouter({
	config = {},
	resolveUserKeys,
	alpacaFactory,
	fetchImpl = pooledFetch,
	logger,
} = {}) {
	const router = express.Router();
	const log = logger || {
		warn() {},
		error() {},
	};

	const requireIdentity = (req, res, next) => {
		const identity = getIdentity(req);
		if (!identity) {
			return sendUnauthorized(res, null, 'Bearer realm="api"');
		}
		req.identity = identity;
		return next();
	};

	const resolveClient = async (req, res) => {
		let resolved;
		try {
			resolved = await resolveUserKeys(req.identity);
		} catch {
			res.status(500).json({ error: "Internal Server Error" });
			return null;
		}
		if (!resolved || !resolved.keys) {
			res.status(409).json({ error: "Alpaca keys are required" });
			return null;
		}
		return alpacaFactory({
			keyId: resolved.keys.apiKey,
			secretKey: resolved.keys.apiSecretKey,
			paper: config.alpacaPaper !== false,
		});
	};

	const upstreamFailure = (req, res, error) => {
		const status = error?.response?.status ?? error?.status;
		const code = error?.code ?? error?.response?.data?.code;
		log.warn("Alpaca request failed", {
			requestId: req.requestId,
			status: typeof status === "number" ? status : undefined,
			code:
				typeof code === "string" || typeof code === "number"
					? String(code)
					: undefined,
		});
		return res.status(502).json({ error: "Alpaca request failed" });
	};

	const withClient = async (req, res, fn) => {
		try {
			const client = await resolveClient(req, res);
			if (!client) return undefined;
			const result = await fn(client);
			return res.json(result);
		} catch (error) {
			return upstreamFailure(req, res, error);
		}
	};

	router.get("/account", requireIdentity, (req, res) =>
		withClient(req, res, (client) => client.getAccount())
	);

	router.get("/clock", requireIdentity, (req, res) =>
		withClient(req, res, (client) => client.getClock())
	);

	router.get("/positions", requireIdentity, (req, res) =>
		withClient(req, res, (client) => client.getPositions())
	);

	router.get("/orders", requireIdentity, async (req, res) => {
		const opts = {};
		const { status, limit, direction, symbols } = req.query;
		if (status !== undefined) {
			if (!ORDER_STATUSES.has(String(status))) {
				return res.status(400).json({ error: "Invalid query parameters" });
			}
			opts.status = String(status);
		}
		if (limit !== undefined) {
			const parsed = parseLimit(limit, 1, 500);
			if (parsed === null) {
				return res.status(400).json({ error: "Invalid query parameters" });
			}
			opts.limit = parsed;
		}
		if (direction !== undefined) {
			if (!DIRECTIONS.has(String(direction))) {
				return res.status(400).json({ error: "Invalid query parameters" });
			}
			opts.direction = String(direction);
		}
		if (symbols !== undefined) {
			const list = String(symbols)
				.split(",")
				.map((symbol) => symbol.trim())
				.filter(Boolean);
			if (list.length === 0 || list.some((symbol) => !SYMBOL_PATTERN.test(symbol))) {
				return res.status(400).json({ error: "Invalid query parameters" });
			}
			opts.symbols = list.join(",");
		}
		return withClient(req, res, (client) => client.getOrders(opts));
	});

	router.post("/orders", requireIdentity, async (req, res) => {
		const body =
			req.body && typeof req.body === "object" && !Array.isArray(req.body)
				? req.body
				: null;
		if (!body) {
			return res.status(400).json({ error: "Invalid order" });
		}
		for (const key of Object.keys(body)) {
			if (!ORDER_FIELDS.has(key)) {
				return res.status(400).json({ error: "Invalid order" });
			}
		}
		const { symbol, side, type, time_in_force: timeInForce } = body;
		if (typeof symbol !== "string" || !SYMBOL_PATTERN.test(symbol)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (!ORDER_SIDES.has(side)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (!ORDER_TYPES.has(type)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (!TIME_IN_FORCE_VALUES.has(timeInForce)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		const hasQty = body.qty !== undefined;
		const hasNotional = body.notional !== undefined;
		if (hasQty === hasNotional) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (hasQty && !isPositiveFinite(body.qty)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (hasNotional && !isPositiveFinite(body.notional)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (
			body.limit_price !== undefined &&
			!isPositiveFinite(body.limit_price)
		) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (body.stop_price !== undefined && !isPositiveFinite(body.stop_price)) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (type === "limit" && body.limit_price === undefined) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (
			(type === "stop" || type === "stop_limit") &&
			body.stop_price === undefined
		) {
			return res.status(400).json({ error: "Invalid order" });
		}
		if (type === "stop_limit" && body.limit_price === undefined) {
			return res.status(400).json({ error: "Invalid order" });
		}
		const order = { symbol, side, type, time_in_force: timeInForce };
		if (hasQty) order.qty = body.qty;
		else order.notional = body.notional;
		if (body.limit_price !== undefined) order.limit_price = body.limit_price;
		if (body.stop_price !== undefined) order.stop_price = body.stop_price;
		return withClient(req, res, (client) => client.createOrder(order));
	});

	router.delete("/orders/:orderId", requireIdentity, async (req, res) => {
		const { orderId } = req.params;
		if (!ORDER_ID_PATTERN.test(orderId)) {
			return res.status(400).json({ error: "Invalid order id" });
		}
		return withClient(req, res, async (client) => {
			const result = await client.cancelOrder(orderId);
			return result === undefined ? { success: true } : result;
		});
	});

	router.get(
		"/account/portfolio/history",
		requireIdentity,
		async (req, res) => {
			const opts = {};
			const { period, timeframe, date_start, date_end, extended_hours } =
				req.query;
			if (period !== undefined) {
				if (!PERIOD_PATTERN.test(String(period))) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.period = String(period);
			}
			if (timeframe !== undefined) {
				if (!TIMEFRAME_PATTERN.test(String(timeframe))) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.timeframe = String(timeframe);
			}
			if (date_start !== undefined) {
				if (!isValidDateString(date_start)) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.date_start = String(date_start);
			}
			if (date_end !== undefined) {
				if (!isValidDateString(date_end)) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.date_end = String(date_end);
			}
			if (extended_hours !== undefined) {
				const value = String(extended_hours).toLowerCase();
				if (value !== "true" && value !== "false") {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.extended_hours = value === "true";
			}
			return withClient(req, res, (client) =>
				client.getPortfolioHistory(opts)
			);
		}
	);

	router.get(
		"/account/activities",
		requireIdentity,
		async (req, res) => {
			const opts = {};
			const pick = (snake, camel) =>
				req.query[snake] !== undefined ? req.query[snake] : req.query[camel];
			const activityTypes = pick("activity_types", "activityTypes");
			if (activityTypes !== undefined) {
				const value = String(activityTypes).trim();
				if (!ACTIVITY_TYPE_PATTERN.test(value)) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.activityTypes = value.split(",");
			}
			const date = req.query.date;
			if (date !== undefined) {
				if (!isValidDateString(date)) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.date = String(date);
			}
			const after = req.query.after;
			if (after !== undefined) {
				if (!isValidDateString(after)) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.after = String(after);
			}
			const until = req.query.until;
			if (until !== undefined) {
				if (!isValidDateString(until)) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.until = String(until);
			}
			const direction = req.query.direction;
			if (direction !== undefined) {
				if (!DIRECTIONS.has(String(direction))) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.direction = String(direction);
			}
			const pageSize = pick("page_size", "pageSize");
			if (pageSize !== undefined) {
				const parsed = parseLimit(pageSize, 1, 100);
				if (parsed === null) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.pageSize = parsed;
			}
			const pageToken = pick("page_token", "pageToken");
			if (pageToken !== undefined) {
				if (!PAGE_TOKEN_PATTERN.test(String(pageToken))) {
					return res.status(400).json({ error: "Invalid query parameters" });
				}
				opts.pageToken = String(pageToken);
			}
			return withClient(req, res, (client) =>
				client.getAccountActivities(opts)
			);
		}
	);

	router.get("/bars/:symbol", requireIdentity, async (req, res) => {
		const { symbol } = req.params;
		if (typeof symbol !== "string" || !SYMBOL_PATTERN.test(symbol)) {
			return res.status(400).json({ error: "Invalid symbol" });
		}
		if (!config.apcaKeyId || !config.apcaSecretKey) {
			return res
				.status(503)
				.json({ error: "Alpaca data credentials are not configured" });
		}
		try {
			const response = await fetchImpl(
				`https://data.alpaca.markets/v2/stocks/${symbol}/bars/latest?feed=iex`,
				{
					method: "GET",
					headers: {
						"APCA-API-KEY-ID": config.apcaKeyId,
						"APCA-API-SECRET-KEY": config.apcaSecretKey,
					},
					signal: AbortSignal.timeout(
						Number(config.upstreamTimeoutMs) > 0
							? Number(config.upstreamTimeoutMs)
							: 8000
					),
				}
			);
			if (!response || !response.ok) {
				log.warn("Alpaca request failed", {
					requestId: req.requestId,
					status: response?.status,
				});
				return res.status(502).json({ error: "Alpaca request failed" });
			}
			const data = await response.json();
			return res.json(data);
		} catch (error) {
			return upstreamFailure(req, res, error);
		}
	});

	return router;
}
