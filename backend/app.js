import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import Alpaca from "@alpacahq/alpaca-trade-api";
import { getConfig } from "./config.js";
import { generateUserIdAndSaveUser } from "./userDetails.js";
import { createLogger } from "./src/utils/logger.js";
import { createMetrics } from "./src/utils/metrics.js";
import { createCache } from "./src/utils/cache.js";

const APP_DEFAULTS = {
	logLevel: "info",
	logBodies: false,
	metricsEnabled: true,
	cacheTtlMs: 30000,
	cacheMaxEntries: 200,
	newsCacheTtlMs: 60000,
	bodyLimit: "100kb",
	shutdownTimeoutMs: 10000,
};

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;

const stripBuyers = (doc) => {
	const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
	const { buyers: _buyers, ...safe } = obj;
	return safe;
};

const resolveConfig = (config) => {
	const resolved = { ...APP_DEFAULTS };
	for (const [key, value] of Object.entries(config || {})) {
		if (value !== undefined) resolved[key] = value;
	}
	return resolved;
};

export function createApp({
	config = getConfig(),
	UserDetails = null,
	ModelDetails = null,
	fetchImpl = fetch,
	logger,
	metrics,
	cache,
} = {}) {
	const cfg = resolveConfig(config);
	const corsOrigins = Array.isArray(cfg.corsOrigins) ? cfg.corsOrigins : [];
	const log =
		logger ||
		createLogger({ level: cfg.logLevel, service: "tensorforce-backend" });
	const metricsEnabled = cfg.metricsEnabled !== false;
	const metricsCollector = metrics || createMetrics();
	const cacheEnabled = Number(cfg.cacheTtlMs) > 0;

	const cacheEvent = (cacheName) => (event) => {
		if (metricsEnabled) metricsCollector.incCache(cacheName, event);
	};
	let modelsCache;
	let newsCache;
	if (cache && typeof cache.getOrLoad === "function") {
		modelsCache = cache;
		newsCache = cache;
	} else {
		modelsCache = createCache({
			ttlMs: cfg.cacheTtlMs,
			maxEntries: cfg.cacheMaxEntries,
			onEvent: cacheEvent("models"),
		});
		newsCache = createCache({
			ttlMs: cacheEnabled ? cfg.newsCacheTtlMs : 0,
			maxEntries: cfg.cacheMaxEntries,
			onEvent: cacheEvent("news"),
		});
	}

	const app = express();
	app.disable("x-powered-by");

	app.use((req, res, next) => {
		const incoming = req.get("X-Request-Id");
		const requestId =
			incoming && REQUEST_ID_PATTERN.test(incoming)
				? incoming
				: crypto.randomUUID();
		req.requestId = requestId;
		res.setHeader("X-Request-Id", requestId);

		const startedAt = process.hrtime.bigint();
		const captureBodies = Boolean(cfg.logBodies);
		let responseBody;
		if (captureBodies) {
			const originalJson = res.json.bind(res);
			res.json = (body) => {
				responseBody = body;
				return originalJson(body);
			};
		}

		res.on("finish", () => {
			const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
			const route = req.route?.path || "unmatched";
			const method = req.method;
			const status = res.statusCode;

			if (metricsEnabled) {
				metricsCollector.recordRequest({
					method,
					route,
					status,
					durationMs,
				});
			}

			const meta = {
				requestId,
				method,
				route,
				status,
				durationMs: Math.round(durationMs * 100) / 100,
			};
			if (captureBodies) {
				if (req.body !== undefined) meta.requestBody = req.body;
				if (responseBody !== undefined) meta.responseBody = responseBody;
			}
			const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
			log[level]("request completed", meta);
		});

		next();
	});

	const corsOptions = {
		...(corsOrigins.length ? { origin: corsOrigins } : {}),
		allowedHeaders: ["Content-Type", "Authorization"],
		exposedHeaders: ["X-Request-Id", "X-Cache"],
	};
	app.use(cors(corsOptions));
	app.use(express.json({ limit: cfg.bodyLimit }));

	const alpaca =
		cfg.alpacaKeyId && cfg.alpacaSecretKey
			? new Alpaca({
					keyId: cfg.alpacaKeyId,
					secretKey: cfg.alpacaSecretKey,
					paper: true,
					usePolygon: false,
			  })
			: null;

	const dbUnavailable = (res, name) =>
		res.status(503).json({
			success: false,
			message: `${name} database is not configured`,
		});

	const logRouteError = (req, message, error) => {
		log.error(message, { error, requestId: req.requestId });
	};

	app.get("/health", (req, res) => {
		res.status(200).json({
			status: "ok",
			uptime: Math.round(process.uptime()),
			databases: {
				customers: Boolean(UserDetails),
				models: Boolean(ModelDetails),
			},
		});
	});

	app.get("/ready", (req, res) => {
		const customersReady = Boolean(
			UserDetails?.db && UserDetails.db.readyState === 1
		);
		const modelsReady = Boolean(
			ModelDetails?.db && ModelDetails.db.readyState === 1
		);
		if (customersReady && modelsReady) {
			return res.status(200).json({
				status: "ready",
				databases: { customers: true, models: true },
			});
		}
		return res.status(503).json({
			status: "not ready",
			databases: { customers: false, models: false },
		});
	});

	if (metricsEnabled) {
		app.get("/metrics", (req, res) => {
			res.setHeader(
				"Content-Type",
				"text/plain; version=0.0.4; charset=utf-8"
			);
			res.status(200).send(metricsCollector.renderPrometheus());
		});
	}

	app.post("/api/createUser", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			await generateUserIdAndSaveUser(UserDetails, req.body || {});
			res.status(201).json({ message: "User created successfully!" });
		} catch (error) {
			logRouteError(req, "Error creating user", error);
			res.status(500).json({ message: "Internal server error" });
		}
	});

	app.post("/api/authenticate", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const { email, apiKey, apiSecretKey } = req.body || {};
			const query = { "user.email": email };
			if (apiKey && apiSecretKey) {
				query["user.apiKey"] = apiKey;
				query["user.apiSecretKey"] = apiSecretKey;
			}

			const existingUser = await UserDetails.findOne(query, { _id: 1 });
			if (existingUser) {
				return res.json({
					success: true,
					message: "Authentication Successful",
				});
			}

			await generateUserIdAndSaveUser(UserDetails, req.body || {});
			return res
				.status(201)
				.json({ message: "User created successfully!" });
		} catch (error) {
			logRouteError(req, "Error during authentication", error);
			return res
				.status(500)
				.json({ success: false, message: "Internal Server Error" });
		}
	});

	app.get("/api/fetchModelDetails", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		const cacheKey = "models:all";
		const cacheHit = modelsCache.has(cacheKey);
		try {
			const modeldetails = await modelsCache.getOrLoad(cacheKey, async () => {
				const docs = await ModelDetails.find({}, { buyers: 0 });
				return docs.map(stripBuyers);
			});
			res.setHeader("X-Cache", cacheHit ? "HIT" : "MISS");
			res.status(200).json({ success: true, modeldetails });
		} catch (error) {
			logRouteError(req, "Error fetching ModelDetails", error);
			res
				.status(500)
				.json({ success: false, message: "Internal server error" });
		}
	});

	app.post("/api/models/add", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const { model_name, description, performance_metrics, price } =
				req.body || {};

			if (!model_name || !price) {
				return res.status(400).json({ error: "Missing required fields." });
			}

			const maxModel = await ModelDetails.findOne({}, { model_id: 1 })
				.sort({ model_id: -1 })
				.lean();
			let nextModelId = (Number(maxModel?.model_id) || 0) + 1;
			let attempts = 0;
			for (;;) {
				try {
					const newModel = new ModelDetails({
						model_id: nextModelId,
						model_name,
						description,
						performance_metrics,
						price,
					});
					await newModel.save();
					break;
				} catch (error) {
					if (error?.code === 11000 && attempts < 3) {
						attempts += 1;
						nextModelId += 1;
						continue;
					}
					throw error;
				}
			}
			modelsCache.delete("models:all");
			return res.status(201).json({ message: "Model added successfully." });
		} catch (error) {
			logRouteError(req, "Error adding model", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.post("/api/models/buyers/add/:model_id", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const { model_id } = req.params;
			const { apiKey, apiSecretKey } = req.body || {};
			if (!apiKey || !apiSecretKey) {
				return res.status(400).json({ error: "Missing required fields." });
			}
			if (!Number.isFinite(Number(model_id))) {
				return res.status(400).json({ error: "Invalid model id." });
			}

			const model = await ModelDetails.findOneAndUpdate(
				{ model_id: Number(model_id) },
				{ $push: { buyers: { apiKey, apiSecretKey } } },
				{ new: true }
			);
			if (!model) {
				return res.status(404).json({ error: "Model not found." });
			}
			return res.status(200).json({ message: "Buyer added successfully." });
		} catch (error) {
			logRouteError(req, "Error adding buyer", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.post("/api/add-transaction/:userId", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const userId = parseInt(req.params.userId, 10);
			if (!Number.isInteger(userId)) {
				return res.status(400).json({ error: "Invalid user id" });
			}
			const result = await UserDetails.updateOne(
				{ "user.user_id": userId },
				{ $push: { transactions: req.body || {} } },
				{ runValidators: true }
			);
			if (!result || result.matchedCount === 0) {
				return res.status(404).json({ error: "User not found" });
			}
			return res.json({ message: "Transaction added successfully" });
		} catch (error) {
			logRouteError(req, "Error adding transaction", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.put("/api/updateKeys", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const { email, apiKey, apiSecretKey } = req.body || {};
			if (!email || !apiKey || !apiSecretKey) {
				return res.status(400).json({ message: "Missing required fields" });
			}
			const result = await UserDetails.updateOne(
				{ "user.email": email },
				{
					$set: {
						"user.$.apiKey": apiKey,
						"user.$.apiSecretKey": apiSecretKey,
					},
				},
				{ runValidators: true }
			);
			if (!result || result.matchedCount === 0) {
				return res.status(404).json({ message: "User not found" });
			}
			return res.json({ message: "API Key and Secret Key updated successfully" });
		} catch (error) {
			logRouteError(req, "Error updating keys", error);
			return res.status(500).json({ message: "Internal server error" });
		}
	});

	app.get("/api/keys/:email", async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		try {
			const { email } = req.params;
			const user = await UserDetails.findOne(
				{ "user.email": email },
				{ "user.apiKey": 1, "user.apiSecretKey": 1 }
			);
			if (!user || !user.user?.[0]) {
				return res
					.status(404)
					.json({ success: false, message: "User not found" });
			}
			const { apiKey, apiSecretKey } = user.user[0];
			return res.json({ success: true, apiKey, apiSecretKey });
		} catch (error) {
			logRouteError(req, "Error fetching user keys", error);
			return res
				.status(500)
				.json({ success: false, message: "Internal server error" });
		}
	});

	app.get("/api/models/buyers/:model_id", async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		try {
			const model = await ModelDetails.findOne(
				{ model_id: Number(req.params.model_id) },
				{ "buyers.apiKey": 1 }
			);
			if (!model) {
				return res.status(404).json({ message: "Model not found" });
			}
			// Only expose the public key id; never return buyer secrets.
			return res.json((model.buyers || []).map(({ apiKey }) => ({ apiKey })));
		} catch (error) {
			logRouteError(req, "Error fetching buyers", error);
			return res.status(500).json({ message: "Internal server error" });
		}
	});

	app.get("/fetchAlpacaData", async (req, res) => {
		if (!alpaca) {
			return res
				.status(503)
				.json({ error: "Alpaca credentials are not configured" });
		}
		try {
			const data = await alpaca.getAccount();
			return res.json(data);
		} catch (error) {
			logRouteError(req, "Error fetching data from Alpaca API", error);
			return res.status(500).json({ error: "Internal Server Error" });
		}
	});

	app.get("/news", async (req, res) => {
		if (!cfg.apcaKeyId || !cfg.apcaSecretKey) {
			return res
				.status(503)
				.json({ message: "Alpaca data credentials are not configured" });
		}
		const cacheKey = "news";
		const cacheHit = newsCache.has(cacheKey);
		const options = {
			method: "GET",
			headers: {
				"APCA-API-KEY-ID": cfg.apcaKeyId,
				"APCA-API-SECRET-KEY": cfg.apcaSecretKey,
			},
		};

		try {
			const data = await newsCache.getOrLoad(cacheKey, async () => {
				const response = await fetchImpl(
					"https://data.alpaca.markets/v1beta1/news",
					options
				);
				if (!response.ok) {
					const error = new Error("Upstream news request failed");
					error.upstreamStatus = response.status;
					error.isUpstreamError = true;
					throw error;
				}
				return response.json();
			});
			res.setHeader("X-Cache", cacheHit ? "HIT" : "MISS");
			return res.json(data);
		} catch (error) {
			if (error?.isUpstreamError) {
				return res
					.status(error.upstreamStatus)
					.json({ message: "Upstream news request failed" });
			}
			logRouteError(req, "Error fetching news", error);
			return res.status(500).json({ message: "Server error" });
		}
	});

	app.use((req, res) => {
		res.status(404).json({ error: "Not Found" });
	});

	app.use((err, req, res, next) => {
		if (res.headersSent) return next(err);
		if (err?.type === "entity.too.large" || err?.status === 413) {
			log.warn("Payload too large", {
				requestId: req.requestId,
				status: 413,
			});
			return res.status(413).json({ error: "Payload Too Large" });
		}
		if (err?.type === "entity.parse.failed") {
			log.warn("Invalid JSON body", {
				requestId: req.requestId,
				status: 400,
			});
			return res.status(400).json({ error: "Invalid JSON" });
		}
		logRouteError(req, "Unhandled error", err);
		return res.status(500).json({ error: "Internal Server Error" });
	});

	return app;
}
