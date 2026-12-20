import crypto from "node:crypto";
import express from "express";
import cors from "cors";
import Alpaca from "@alpacahq/alpaca-trade-api";
import { getConfig, validateConfig } from "./config.js";
import { generateUserIdAndSaveUser } from "./userDetails.js";
import {
	createAuthMiddleware,
	authErrorHandler,
	getIdentity,
	sendUnauthorized,
} from "./auth.js";
import {
	parseEncryptionKey,
	encryptSecret,
	decryptSecret,
	secretFingerprint,
	isEncrypted,
} from "./crypto.js";
import { createAlpacaRouter } from "./alpaca.js";
import { createMarketRouter, createSentimentService } from "./market.js";
import { pooledFetch } from "./http.js";
import { createLogger } from "./src/utils/logger.js";
import { createMetrics } from "./src/utils/metrics.js";
import { createCache } from "./src/utils/cache.js";
import { sendError } from "./error-response.js";

const APP_DEFAULTS = {
	nodeEnv: "development",
	logLevel: "info",
	logBodies: false,
	metricsEnabled: true,
	cacheTtlMs: 30000,
	cacheMaxEntries: 200,
	newsCacheTtlMs: 60000,
	bodyLimit: "100kb",
	shutdownTimeoutMs: 10000,
	auth0Domain: "",
	auth0Audience: "",
	auth0Issuer: "",
	auth0JwksUri: "",
	auth0ClaimNamespace: "",
	apiKeyEncryptionKey: "",
	keyId: "v1",
	alpacaPaper: true,
	mlServiceToken: "",
	corsOrigins: [],
};

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;
const DASHBOARD_SYMBOL_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;

const KEY_PROJECTION = {
	"user.user_id": 1,
	"user.email": 1,
	"user.auth0Sub": 1,
	"user.apiKey": 1,
	"user.apiSecretKey": 1,
	"user.apiKeyFingerprint": 1,
};

const defaultIssuerForDomain = (domain) => {
	if (!domain) return "";
	const trimmed = String(domain).trim().replace(/\/+$/, "");
	if (/^https?:\/\//i.test(trimmed)) return `${trimmed}/`;
	return `https://${trimmed}/`;
};

const stripBuyers = (doc) => {
	const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
	const { buyers: _buyers, ...safe } = obj;
	return safe;
};

const normalizeEmail = (value) =>
	typeof value === "string" ? value.trim().toLowerCase() : "";

const isValidKeyValue = (value) =>
	typeof value === "string" &&
	value.trim().length > 0 &&
	value.length <= 512;

const safeEqual = (left, right) => {
	if (typeof left !== "string" || typeof right !== "string") return false;
	const a = Buffer.from(left, "utf8");
	const b = Buffer.from(right, "utf8");
	if (a.length !== b.length) return false;
	return crypto.timingSafeEqual(a, b);
};

const pickUserEntry = (doc, matcher) => {
	const entries = Array.isArray(doc?.user) ? doc.user : [];
	if (entries.length === 0) return null;
	if (typeof matcher === "function") {
		const matched = entries.find(matcher);
		if (matched) return matched;
	}
	return entries.length === 1 ? entries[0] : null;
};

const resolveConfig = (config) => {
	const resolved = { ...APP_DEFAULTS };
	for (const [key, value] of Object.entries(config || {})) {
		if (value !== undefined) resolved[key] = value;
	}
	const nodeEnv = resolved.nodeEnv || "development";
	resolved.nodeEnv = nodeEnv;
	if (!resolved.auth0Issuer && resolved.auth0Domain) {
		resolved.auth0Issuer = defaultIssuerForDomain(resolved.auth0Domain);
	}
	if (!resolved.keyId) resolved.keyId = "v1";
	resolved.authRequired =
		nodeEnv === "production" || resolved.authRequired === true;
	if (config?.allowLegacyPlaintextKeys === undefined) {
		resolved.allowLegacyPlaintextKeys = nodeEnv !== "production";
	}
	if (resolved.alpacaPaper === undefined) resolved.alpacaPaper = true;
	return resolved;
};

const resolveEncryptionKey = (cfg) => {
	if (!cfg.apiKeyEncryptionKey) return null;
	try {
		if (Buffer.isBuffer(cfg.apiKeyEncryptionKey)) {
			return cfg.apiKeyEncryptionKey.length === 32
				? cfg.apiKeyEncryptionKey
				: null;
		}
		return parseEncryptionKey(cfg.apiKeyEncryptionKey);
	} catch {
		return null;
	}
};

export function createApp({
	config = getConfig(),
	UserDetails = null,
	ModelDetails = null,
	fetchImpl = pooledFetch,
	logger,
	metrics,
	cache,
	alpacaFactory,
} = {}) {
	const cfg = resolveConfig(config);
	validateConfig(cfg);
	const log =
		logger ||
		createLogger({ level: cfg.logLevel, service: "tensorforce-backend" });
	const metricsEnabled = cfg.metricsEnabled !== false;
	const metricsCollector = metrics || createMetrics();
	const cacheEnabled = Number(cfg.cacheTtlMs) > 0;
	const encryptionKey = resolveEncryptionKey(cfg);
	const allowLegacyPlaintext = cfg.allowLegacyPlaintextKeys !== false;
	const requireAuth = createAuthMiddleware(cfg);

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
				if (!req.path?.startsWith("/api/internal/")) {
					responseBody = body;
				}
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

	const corsOrigins = Array.isArray(cfg.corsOrigins) ? cfg.corsOrigins : [];
	const corsOptions = {
		...(corsOrigins.length ? { origin: corsOrigins } : {}),
		allowedHeaders: ["Content-Type", "Authorization"],
		exposedHeaders: ["X-Request-Id", "X-Cache"],
		maxAge: 86400,
	};
	app.use(cors(corsOptions));
	app.use(express.json({ limit: cfg.bodyLimit }));

	const defaultAlpacaFactory = ({ keyId, secretKey, paper }) =>
		new Alpaca({ keyId, secretKey, paper, usePolygon: false });
	const clientFactory = alpacaFactory || defaultAlpacaFactory;
	const alpaca =
		cfg.alpacaKeyId && cfg.alpacaSecretKey
			? clientFactory({
					keyId: cfg.alpacaKeyId,
					secretKey: cfg.alpacaSecretKey,
					paper: cfg.alpacaPaper,
			  })
			: null;

	const dbUnavailable = (res, name) =>
		sendError(res, 503, `${name} database is not configured`);

	const logRouteError = (req, message, error) => {
		log.error(message, { error, requestId: req.requestId });
	};

	const decryptKeysForEntry = (entry = {}) => {
		const idPart =
			entry.user_id !== undefined && entry.user_id !== null
				? String(entry.user_id)
				: "";
		const decryptField = (value, field) => {
			if (value === undefined || value === null || value === "") {
				return undefined;
			}
			return decryptSecret(value, {
				key: encryptionKey,
				aad: `user:${idPart}:${field}`,
				allowLegacyPlaintext,
			});
		};
		return {
			apiKey: decryptField(entry.apiKey, "apiKey"),
			apiSecretKey: decryptField(entry.apiSecretKey, "apiSecretKey"),
		};
	};

		const resolveUserKeys = async (identity) => {
		if (!UserDetails || !identity) return { keys: null };
		const doc = await UserDetails.findOne(
			{ "user.auth0Sub": identity.sub },
			KEY_PROJECTION
		);
		if (!doc) return { keys: null };
		const entry = pickUserEntry(doc, (u) => u.auth0Sub === identity.sub);
		if (!entry || !entry.apiKey || !entry.apiSecretKey) {
			return { keys: null };
		}
		const decrypted = decryptKeysForEntry(entry);
		if (!decrypted.apiKey || !decrypted.apiSecretKey) {
			return { keys: null };
		}
		return {
			keys: {
				apiKey: decrypted.apiKey,
				apiSecretKey: decrypted.apiSecretKey,
				user_id: entry.user_id,
				email: entry.email,
			},
			doc,
			entry,
		};
	};

	const resolveBuyerUserEntry = async (buyer, modelId) => {
		let fingerprint =
			typeof buyer.apiKeyFingerprint === "string"
				? buyer.apiKeyFingerprint
				: "";
		if (!fingerprint && buyer.apiKey && encryptionKey) {
			try {
				const plainApiKey = decryptSecret(buyer.apiKey, {
					key: encryptionKey,
					aad: `buyer:${modelId}:apiKey`,
					allowLegacyPlaintext,
				});
				fingerprint = secretFingerprint(plainApiKey, encryptionKey);
			} catch {
				fingerprint = "";
			}
		}
		const buyerEmail = normalizeEmail(buyer.email);
		const lookups = [];
		if (buyer.userId !== undefined && buyer.userId !== null) {
			lookups.push({
				filter: { "user.user_id": buyer.userId },
				matcher: (entry) =>
					Number(entry.user_id) === Number(buyer.userId),
			});
		}
		if (buyerEmail) {
			lookups.push({
				filter: { "user.email": buyerEmail },
				matcher: (entry) =>
					normalizeEmail(entry.email) === buyerEmail,
			});
		}
		if (fingerprint) {
			lookups.push({
				filter: { "user.apiKeyFingerprint": fingerprint },
				matcher: (entry) => entry.apiKeyFingerprint === fingerprint,
			});
		}
		for (const lookup of lookups) {
			const doc = await UserDetails.findOne(
				lookup.filter,
				KEY_PROJECTION
			);
			if (!doc) continue;
			const entry = pickUserEntry(doc, lookup.matcher);
			if (!entry) continue;
			const decrypted = decryptKeysForEntry(entry);
			if (!decrypted.apiKey || !decrypted.apiSecretKey) continue;
			return {
				userId: entry.user_id,
				email: normalizeEmail(entry.email) || buyerEmail,
				apiKey: decrypted.apiKey,
				apiSecretKey: decrypted.apiSecretKey,
			};
		}
		return null;
	};

	const requireMlServiceToken = (req, res, next) => {
		const supplied =
			typeof req.get("x-ml-service-token") === "string"
				? req.get("x-ml-service-token")
				: "";
		if (!cfg.mlServiceToken || !safeEqual(supplied, cfg.mlServiceToken)) {
			return sendError(res, 401, "Unauthorized");
		}
		return next();
	};

	const authorizeAuthUser = async (identity, targetEmail) => {
		if (!identity) return { status: 401 };
		if (identity.email && !identity.emailVerified) {
			return { status: 403 };
		}
		const normalizedTarget = normalizeEmail(targetEmail);
		if (
			identity.email &&
			normalizedTarget &&
			normalizeEmail(identity.email) !== normalizedTarget
		) {
			return { status: 403 };
		}
		const bySub = await UserDetails.findOne(
			{ "user.auth0Sub": identity.sub },
			KEY_PROJECTION
		);
		let doc = bySub;
		let entry = doc
			? pickUserEntry(doc, (u) => u.auth0Sub === identity.sub)
			: null;
		if (!entry) {
			if (!identity.email || !identity.emailVerified) {
				return { status: 403 };
			}
			const lookupEmail = normalizedTarget || normalizeEmail(identity.email);
			const byEmail = await UserDetails.findOne(
				{ "user.email": lookupEmail },
				KEY_PROJECTION
			);
			if (!byEmail) return { status: 404 };
			doc = byEmail;
			entry = pickUserEntry(
				byEmail,
				(u) => normalizeEmail(u.email) === lookupEmail
			);
			if (!entry) return { status: 404 };
			if (!entry.auth0Sub || entry.auth0Sub !== identity.sub) {
				return { status: 403 };
			}
		}
		if (
			normalizedTarget &&
			normalizeEmail(entry.email) !== normalizedTarget
		) {
			return { status: 403 };
		}
		if (
			identity.email &&
			identity.emailVerified &&
			normalizeEmail(entry.email) !== normalizeEmail(identity.email)
		) {
			return { status: 403 };
		}
		return { status: 200, doc, entry };
	};

	const syncAuth0Identity = async (identity, body = {}) => {
		if (!identity) {
			return { status: 401, body: { error: "Unauthorized" } };
		}
		const normalizedBodyEmail = normalizeEmail(body.email);
		if (
			body.email &&
			identity.email &&
			normalizedBodyEmail !== normalizeEmail(identity.email)
		) {
			return { status: 403, body: { error: "Email mismatch" } };
		}
		if (identity.email && !identity.emailVerified) {
			return { status: 403, body: { error: "Email not verified" } };
		}
		const bySub = await UserDetails.findOne(
			{ "user.auth0Sub": identity.sub },
			KEY_PROJECTION
		);
		if (bySub) {
			const entry = pickUserEntry(
				bySub,
				(u) => u.auth0Sub === identity.sub
			);
			const storedEmail = normalizeEmail(entry?.email);
			if (body.email && normalizedBodyEmail !== storedEmail) {
				return { status: 403, body: { error: "Email mismatch" } };
			}
			if (
				identity.email &&
				identity.emailVerified &&
				storedEmail &&
				normalizeEmail(identity.email) !== storedEmail
			) {
				return { status: 403, body: { error: "Email mismatch" } };
			}
			return {
				status: 200,
				body: { success: true, message: "Authentication Successful" },
				entry,
				doc: bySub,
			};
		}
		if (!identity.email) {
			return { status: 400, body: { error: "Email claim required" } };
		}
		if (!identity.emailVerified) {
			return { status: 403, body: { error: "Email not verified" } };
		}
		const tokenEmail = normalizeEmail(identity.email);
		if (normalizedBodyEmail && normalizedBodyEmail !== tokenEmail) {
			return { status: 403, body: { error: "Email mismatch" } };
		}
		const byEmail = await UserDetails.findOne(
			{ "user.email": tokenEmail },
			KEY_PROJECTION
		);
		if (byEmail) {
			const entry = pickUserEntry(
				byEmail,
				(u) => normalizeEmail(u.email) === tokenEmail
			);
			if (entry?.auth0Sub && entry.auth0Sub !== identity.sub) {
				return {
					status: 409,
					body: {
						error: "Account already linked to another identity",
					},
				};
			}
			if (!entry?.auth0Sub) {
				const linkResult = await UserDetails.updateOne(
					{ _id: byEmail._id, "user.email": tokenEmail },
					{ $set: { "user.$.auth0Sub": identity.sub } },
					{ runValidators: true }
				);
				if (!linkResult || linkResult.matchedCount === 0) {
					return { status: 404, body: { error: "User not found" } };
				}
			}
			return {
				status: 200,
				body: { success: true, message: "Authentication Successful" },
				entry: entry
					? { ...entry, auth0Sub: identity.sub }
					: entry,
				doc: byEmail,
			};
		}
		try {
			await generateUserIdAndSaveUser(UserDetails, {
				username: body.username,
				email: tokenEmail,
				auth0Sub: identity.sub,
			});
		} catch (error) {
			if (error?.code === 11000) {
				const raced = await UserDetails.findOne(
					{ "user.auth0Sub": identity.sub },
					KEY_PROJECTION
				);
				if (raced) {
					const entry = pickUserEntry(
						raced,
						(u) => u.auth0Sub === identity.sub
					);
					return {
						status: 200,
						body: {
							success: true,
							message: "Authentication Successful",
						},
						entry,
						doc: raced,
					};
				}
			}
			throw error;
		}
		return {
			status: 200,
			body: { success: true, message: "Authentication Successful" },
			entry: null,
			doc: null,
		};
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
		return sendError(res, 503, "Not ready");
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

	app.post("/api/createUser", requireAuth, async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		const body = req.body || {};
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		try {
			if (authMode && !identity) {
				return sendUnauthorized(res, null, 'Bearer realm="api"');
			}
			if (
				authMode &&
				identity.email &&
				!identity.emailVerified
			) {
				return sendError(res, 403, "Email not verified");
			}
			if (
				authMode &&
				body.email &&
				identity.email &&
				normalizeEmail(body.email) !== normalizeEmail(identity.email)
			) {
				return sendError(res, 403, "Email mismatch");
			}
			let email;
			if (authMode) {
				if (!identity.email) {
					return sendError(res, 400, "Email claim required");
				}
				if (!identity.emailVerified) {
					return sendError(res, 403, "Email not verified");
				}
				email = normalizeEmail(identity.email);
				if (body.email && normalizeEmail(body.email) !== email) {
					return sendError(res, 403, "Email mismatch");
				}
			} else {
				email = normalizeEmail(body.email);
			}
			if (!email) {
				return sendError(res, 400, "Email is required");
			}
			const existing = await UserDetails.findOne(
				{ "user.email": email },
				{ _id: 1 }
			);
			if (existing) {
				return sendError(res, 409, "User already exists");
			}
			const auth0Sub = authMode ? identity.sub : body.auth0Sub;
			if (auth0Sub) {
				const existingSub = await UserDetails.findOne(
					{ "user.auth0Sub": auth0Sub },
					{ _id: 1 }
				);
				if (existingSub) {
					return sendError(res, 409, "User already exists");
				}
			}
			const hasKeys =
				body.apiKey !== undefined ||
				body.apiSecretKey !== undefined;
			if (hasKeys) {
				if (!isValidKeyValue(body.apiKey) || !isValidKeyValue(body.apiSecretKey)) {
					return sendError(res, 400, "Missing required fields");
				}
				if (!encryptionKey) {
					return sendError(res, 503, "Key encryption is not configured");
				}
			}
			try {
				await generateUserIdAndSaveUser(
					UserDetails,
					{ username: body.username, email, auth0Sub },
					hasKeys
						? {
								prepareUser: (user_id) => ({
									apiKey: encryptSecret(body.apiKey, {
										key: encryptionKey,
										keyId: cfg.keyId,
										aad: `user:${user_id}:apiKey`,
									}),
									apiSecretKey: encryptSecret(body.apiSecretKey, {
										key: encryptionKey,
										keyId: cfg.keyId,
										aad: `user:${user_id}:apiSecretKey`,
									}),
									apiKeyFingerprint: secretFingerprint(
										body.apiKey,
										encryptionKey
									),
								}),
						  }
						: {}
				);
			} catch (error) {
				if (error?.code === 11000) {
					return sendError(res, 409, "User already exists");
				}
				throw error;
			}
			return res.status(201).json({ message: "User created successfully!" });
		} catch (error) {
			logRouteError(req, "Error creating user", error);
			return sendError(res, 500, "Internal server error");
		}
	});

	app.post("/api/authenticate", requireAuth, async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		const body = req.body || {};
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		const normalizedBodyEmail = normalizeEmail(body.email);
		try {
			if (authMode) {
				const synced = await syncAuth0Identity(identity, body);
				if (synced.status === 401) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				if (synced.status !== 200) {
					return sendError(res, synced.status, synced.body.error);
				}
				return res.json(synced.body);
			}

			const email = normalizedBodyEmail;
			if (!email) {
				return sendError(res, 400, "Email is required");
			}
			const existingUser = await UserDetails.findOne(
				{ "user.email": email },
				{ _id: 1 }
			);
			const hasProvidedKeys =
				body.apiKey !== undefined || body.apiSecretKey !== undefined;
			if (existingUser) {
				if (hasProvidedKeys) {
					const storedUser = await UserDetails.findOne(
						{ "user.email": email },
						{
							"user.user_id": 1,
							"user.email": 1,
							"user.apiKey": 1,
							"user.apiSecretKey": 1,
						}
					);
					const entry = storedUser
						? pickUserEntry(
								storedUser,
								(u) => normalizeEmail(u.email) === email
						  )
						: null;
					if (!entry) {
						return sendError(res, 401, "Invalid credentials");
					}
					let decrypted;
					try {
						decrypted = decryptKeysForEntry(entry);
					} catch {
						return sendError(res, 401, "Invalid credentials");
					}
					const apiKeyMatches = safeEqual(
						typeof body.apiKey === "string" ? body.apiKey : "",
						decrypted.apiKey
					);
					const secretMatches = safeEqual(
						typeof body.apiSecretKey === "string" ? body.apiSecretKey : "",
						decrypted.apiSecretKey
					);
					if (!apiKeyMatches || !secretMatches) {
						return sendError(res, 401, "Invalid credentials");
					}
				}
				return res.json({
					success: true,
					message: "Authentication Successful",
				});
			}

			const providedApiKey = body.apiKey;
			const providedSecret = body.apiSecretKey;
			const hasKeys =
				(providedApiKey !== undefined &&
					providedApiKey !== null &&
					providedApiKey !== "") ||
				(providedSecret !== undefined &&
					providedSecret !== null &&
					providedSecret !== "");
			if (hasKeys) {
				if (
					!isValidKeyValue(providedApiKey) ||
					!isValidKeyValue(providedSecret)
				) {
					return sendError(res, 400, "Missing required fields");
				}
				if (!encryptionKey) {
					return sendError(res, 503, "Key encryption is not configured");
				}
			}
			try {
				await generateUserIdAndSaveUser(
					UserDetails,
					{ username: body.username, email },
					hasKeys
						? {
								prepareUser: (user_id) => ({
									apiKey: encryptSecret(providedApiKey, {
										key: encryptionKey,
										keyId: cfg.keyId,
										aad: `user:${user_id}:apiKey`,
									}),
									apiSecretKey: encryptSecret(providedSecret, {
										key: encryptionKey,
										keyId: cfg.keyId,
										aad: `user:${user_id}:apiSecretKey`,
									}),
									apiKeyFingerprint: secretFingerprint(
										providedApiKey,
										encryptionKey
									),
								}),
						  }
						: {}
				);
			} catch (error) {
				if (error?.code === 11000) {
					const raced = await UserDetails.findOne(
						{ "user.email": email },
						{ _id: 1 }
					);
					if (raced) {
						return res.json({
							success: true,
							message: "Authentication Successful",
						});
					}
				}
				throw error;
			}
			return res.json({
				success: true,
				message: "Authentication Successful",
			});
		} catch (error) {
			logRouteError(req, "Error during authentication", error);
			return sendError(res, 500, "Internal Server Error");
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
			return sendError(res, 500, "Internal server error");
		}
	});

	app.post("/api/models/add", requireAuth, async (req, res) => {
		if (!ModelDetails) return dbUnavailable(res, "Models");
		const identity = getIdentity(req);
		if (cfg.authRequired && !identity) {
			return sendUnauthorized(res, null, 'Bearer realm="api"');
		}
		try {
			const { model_name, description, performance_metrics, price } =
				req.body || {};
			const validName =
				typeof model_name === "string" && model_name.trim().length > 0;
			const validPrice =
				typeof price === "number" &&
				Number.isFinite(price) &&
				price >= 0;
			if (!validName || !validPrice) {
				return sendError(res, 400, "Missing required fields.");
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
			return sendError(res, 500, "Internal Server Error");
		}
	});

	app.post(
		"/api/models/buyers/add/:model_id",
		requireAuth,
		async (req, res) => {
			if (!ModelDetails) return dbUnavailable(res, "Models");
			const modelId = Number(req.params.model_id);
			const identity = getIdentity(req);
			const authMode = cfg.authRequired || Boolean(identity);
			try {
				if (!Number.isInteger(modelId) || modelId <= 0) {
					return sendError(res, 400, "Invalid model id.");
				}
				const body = req.body || {};
				if (authMode) {
					if (!identity) {
						return sendUnauthorized(res, null, 'Bearer realm="api"');
					}
					if (
						body.apiKey !== undefined ||
						body.apiSecretKey !== undefined
					) {
						return sendError(
							res,
							400,
							"Credential fields are not accepted."
						);
					}
					const userDoc = await UserDetails?.findOne(
						{ "user.auth0Sub": identity.sub },
						KEY_PROJECTION
					);
					const entry = userDoc
						? pickUserEntry(userDoc, (u) => u.auth0Sub === identity.sub)
						: null;
					if (!entry || !entry.apiKey || !entry.apiSecretKey) {
						return sendError(res, 409, "Alpaca keys are required.");
					}
					if (!encryptionKey) {
						return sendError(res, 503, "Key encryption is not configured");
					}
					const decrypted = decryptKeysForEntry(entry);
					if (!decrypted.apiKey) {
						return sendError(res, 409, "Alpaca keys are required.");
					}
					const apiKey = decrypted.apiKey;
					const fingerprint = secretFingerprint(apiKey, encryptionKey);
					const buyerEmail = normalizeEmail(
						entry.email ||
							(identity.emailVerified ? identity.email : "")
					);
					const existingModel = await ModelDetails.findOne(
						{ model_id: modelId },
						{ buyers: 1 }
					);
					if (!existingModel) {
						return sendError(res, 404, "Model not found.");
					}
					const buyers = Array.isArray(existingModel.buyers)
						? existingModel.buyers
						: [];
					const duplicate = buyers.some((buyer) => {
						if (
							buyer.apiKeyFingerprint &&
							buyer.apiKeyFingerprint === fingerprint
						) {
							return true;
						}
						if (
							buyerEmail &&
							normalizeEmail(buyer.email) === buyerEmail
						) {
							return true;
						}
						if (buyer.apiKey) {
							if (buyer.apiKey === apiKey) return true;
							if (isEncrypted(buyer.apiKey)) {
								try {
									const legacy = decryptSecret(buyer.apiKey, {
										key: encryptionKey,
										aad: `buyer:${modelId}:apiKey`,
										allowLegacyPlaintext,
									});
									if (legacy === apiKey) return true;
								} catch {
									return false;
								}
							}
						}
						return false;
					});
					if (duplicate) {
						return sendError(res, 409, "Buyer already exists.");
					}
					const buyerEntry = {
						apiKeyFingerprint: fingerprint,
						purchasedAt: new Date(),
					};
					if (
						entry.user_id !== undefined &&
						entry.user_id !== null
					) {
						buyerEntry.userId = entry.user_id;
					}
					if (buyerEmail) buyerEntry.email = buyerEmail;
					const model = await ModelDetails.findOneAndUpdate(
						{ model_id: modelId },
						{ $push: { buyers: buyerEntry } },
						{ new: true }
					);
					if (!model) {
						return sendError(res, 404, "Model not found.");
					}
					return res
						.status(200)
						.json({ message: "Buyer added successfully." });
				}

				const { apiKey, apiSecretKey } = body;
				if (!isValidKeyValue(apiKey) || !isValidKeyValue(apiSecretKey)) {
					return sendError(res, 400, "Missing required fields.");
				}
				if (!encryptionKey) {
					return sendError(res, 503, "Key encryption is not configured");
				}
				const buyerEntry = {
					apiKey: encryptSecret(apiKey, {
						key: encryptionKey,
						keyId: cfg.keyId,
						aad: `buyer:${modelId}:apiKey`,
					}),
					apiKeyFingerprint: secretFingerprint(apiKey, encryptionKey),
					purchasedAt: new Date(),
				};
				const model = await ModelDetails.findOneAndUpdate(
					{ model_id: modelId },
					{ $push: { buyers: buyerEntry } },
					{ new: true }
				);
				if (!model) {
					return sendError(res, 404, "Model not found.");
				}
				return res
					.status(200)
					.json({ message: "Buyer added successfully." });
			} catch (error) {
				logRouteError(req, "Error adding buyer", error);
				return sendError(res, 500, "Internal Server Error");
			}
		}
	);

	app.post(
		"/api/add-transaction/:userId",
		requireAuth,
		async (req, res) => {
			if (!UserDetails) return dbUnavailable(res, "Customers");
			const rawUserId = String(req.params.userId ?? "");
			const userId = Number(rawUserId);
			const identity = getIdentity(req);
			const authMode = cfg.authRequired || Boolean(identity);
			try {
				if (!/^\d+$/.test(rawUserId) || !Number.isInteger(userId) || userId <= 0) {
					return sendError(res, 400, "Invalid user id");
				}
				const body = req.body || {};
				const modelId = body.model_id;
				const amount = body.amount;
				const transactionType = body.transaction_type;
				let transactionDate;
				if (
					!Number.isInteger(modelId) ||
					modelId <= 0 ||
					typeof amount !== "number" ||
					!Number.isFinite(amount) ||
					(transactionType !== "buy" && transactionType !== "sell")
				) {
					return sendError(res, 400, "Invalid transaction");
				}
				if (body.transaction_date !== undefined) {
					const parsedDate = new Date(body.transaction_date);
					if (Number.isNaN(parsedDate.getTime())) {
						return sendError(res, 400, "Invalid transaction");
					}
					transactionDate = body.transaction_date;
				}
				const transaction = {
					model_id: modelId,
					amount,
					transaction_type: transactionType,
				};
				if (transactionDate !== undefined) {
					transaction.transaction_date = transactionDate;
				}
				if (authMode) {
					if (!identity) {
						return sendUnauthorized(res, null, 'Bearer realm="api"');
					}
					const userDoc = await UserDetails.findOne(
						{ "user.auth0Sub": identity.sub },
						{ "user.user_id": 1, "user.email": 1, "user.auth0Sub": 1 }
					);
					const entry = userDoc
						? pickUserEntry(userDoc, (u) => u.auth0Sub === identity.sub)
						: null;
					if (!entry) {
						return sendError(res, 404, "User not found");
					}
					if (Number(entry.user_id) !== userId) {
						return sendError(res, 403, "Forbidden");
					}
				}
				const result = await UserDetails.updateOne(
					{ "user.user_id": userId },
					{ $push: { transactions: transaction } },
					{ runValidators: true }
				);
				if (!result || result.matchedCount === 0) {
					return sendError(res, 404, "User not found");
				}
				return res.json({ message: "Transaction added successfully" });
			} catch (error) {
				logRouteError(req, "Error adding transaction", error);
				return sendError(res, 500, "Internal Server Error");
			}
		}
	);

	app.put("/api/updateKeys", requireAuth, async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		const { email, apiKey, apiSecretKey } = req.body || {};
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		const normalizedEmail = normalizeEmail(email);
		try {
			if (authMode) {
				if (!identity) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				if (!isValidKeyValue(apiKey) || !isValidKeyValue(apiSecretKey)) {
					return sendError(res, 400, "Missing required fields");
				}
				if (!encryptionKey) {
					return sendError(res, 503, "Key encryption is not configured");
				}
				if (
					email !== undefined &&
					email !== null &&
					email !== "" &&
					identity.email &&
					normalizedEmail !== normalizeEmail(identity.email)
				) {
					return sendError(res, 403, "Email mismatch");
				}
				const authorized = await authorizeAuthUser(
					identity,
					email ? normalizedEmail : null
				);
				if (authorized.status === 401) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				if (authorized.status === 403) {
					return sendError(res, 403, "Forbidden");
				}
				if (authorized.status === 404) {
					return sendError(res, 404, "User not found");
				}
				const { entry } = authorized;
				if (email && normalizeEmail(entry.email) !== normalizedEmail) {
					return sendError(res, 403, "Email mismatch");
				}
				const aadId =
					entry.user_id !== undefined && entry.user_id !== null
						? String(entry.user_id)
						: String(authorized.doc?._id ?? normalizedEmail);
				const encryptedApiKey = encryptSecret(apiKey, {
					key: encryptionKey,
					keyId: cfg.keyId,
					aad: `user:${aadId}:apiKey`,
				});
				const encryptedSecret = encryptSecret(apiSecretKey, {
					key: encryptionKey,
					keyId: cfg.keyId,
					aad: `user:${aadId}:apiSecretKey`,
				});
				const fingerprint = secretFingerprint(apiKey, encryptionKey);
				const result = await UserDetails.updateOne(
					{ "user.auth0Sub": identity.sub },
					{
						$set: {
							"user.$.apiKey": encryptedApiKey,
							"user.$.apiSecretKey": encryptedSecret,
							"user.$.apiKeyFingerprint": fingerprint,
						},
					},
					{ runValidators: true }
				);
				if (!result || result.matchedCount === 0) {
					return sendError(res, 404, "User not found");
				}
				deleteDashboardSnapshot(identity.sub);
				return res.json({
					message: "API Key and Secret Key updated successfully",
				});
			}

			if (!normalizedEmail || !isValidKeyValue(apiKey) || !isValidKeyValue(apiSecretKey)) {
				return sendError(res, 400, "Missing required fields");
			}
			if (!encryptionKey) {
				return sendError(res, 503, "Key encryption is not configured");
			}
			const userDoc = await UserDetails.findOne(
				{ "user.email": normalizedEmail },
				{ "user.user_id": 1, "user.email": 1 }
			);
			if (!userDoc) {
				return sendError(res, 404, "User not found");
			}
			const entry = pickUserEntry(
				userDoc,
				(u) => normalizeEmail(u.email) === normalizedEmail
			);
			const aadId =
				entry?.user_id !== undefined && entry?.user_id !== null
					? String(entry.user_id)
					: String(userDoc._id ?? normalizedEmail);
			const encryptedApiKey = encryptSecret(apiKey, {
				key: encryptionKey,
				keyId: cfg.keyId,
				aad: `user:${aadId}:apiKey`,
			});
			const encryptedSecret = encryptSecret(apiSecretKey, {
				key: encryptionKey,
				keyId: cfg.keyId,
				aad: `user:${aadId}:apiSecretKey`,
			});
			const fingerprint = secretFingerprint(apiKey, encryptionKey);
			const result = await UserDetails.updateOne(
				{ "user.email": normalizedEmail },
				{
					$set: {
						"user.$.apiKey": encryptedApiKey,
						"user.$.apiSecretKey": encryptedSecret,
						"user.$.apiKeyFingerprint": fingerprint,
					},
				},
				{ runValidators: true }
			);
			if (!result || result.matchedCount === 0) {
				return sendError(res, 404, "User not found");
			}
			return res.json({
				message: "API Key and Secret Key updated successfully",
			});
		} catch (error) {
			logRouteError(req, "Error updating keys", error);
			return sendError(res, 500, "Internal server error");
		}
	});

	app.get("/api/keys/:email", requireAuth, async (req, res) => {
		res.setHeader("Cache-Control", "no-store");
		if (!UserDetails) return dbUnavailable(res, "Customers");
		const targetEmail = normalizeEmail(req.params.email);
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		try {
			if (authMode) {
				if (!identity) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				if (identity.email && !identity.emailVerified) {
					return sendError(res, 403, "Forbidden");
				}
				const authorized = await authorizeAuthUser(identity, targetEmail);
				if (authorized.status === 401) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				if (authorized.status === 403) {
					return sendError(res, 403, "Forbidden");
				}
				if (authorized.status === 404) {
					return sendError(res, 404, "User not found");
				}
				const decrypted = decryptKeysForEntry(authorized.entry);
				return res.json({
					success: true,
					hasApiKey: Boolean(decrypted.apiKey),
					hasApiSecretKey: Boolean(decrypted.apiSecretKey),
				});
			}
			const user = await UserDetails.findOne(
				{ "user.email": targetEmail },
				{ "user.user_id": 1, "user.apiKey": 1, "user.apiSecretKey": 1 }
			);
			if (!user || !user.user?.[0]) {
				return sendError(res, 404, "User not found");
			}
			const decrypted = decryptKeysForEntry(user.user[0]);
			return res.json({
				success: true,
				hasApiKey: Boolean(decrypted.apiKey),
				hasApiSecretKey: Boolean(decrypted.apiSecretKey),
			});
		} catch (error) {
			logRouteError(req, "Error fetching user keys", error);
			return sendError(res, 500, "Internal server error");
		}
	});

	app.get("/api/models/buyers/:model_id", requireAuth, async (req, res) => {
		res.setHeader("Cache-Control", "no-store");
		if (!ModelDetails) return dbUnavailable(res, "Models");
		const modelId = Number(req.params.model_id);
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		try {
			if (!Number.isFinite(modelId)) {
				return sendError(res, 400, "Invalid model id");
			}
			if (authMode) {
				if (!identity) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				const model = await ModelDetails.findOne(
					{ model_id: modelId },
					{
						"buyers.email": 1,
						"buyers.apiKeyFingerprint": 1,
						"buyers.apiKey": 1,
					}
				);
				if (!model) {
					return sendError(res, 404, "Model not found");
				}
				const userDoc = await UserDetails?.findOne(
					{ "user.auth0Sub": identity.sub },
					KEY_PROJECTION
				);
				const entry = userDoc
					? pickUserEntry(userDoc, (u) => u.auth0Sub === identity.sub)
					: null;
				if (!entry) return res.json([]);
				let callerApiKey;
				try {
					callerApiKey = decryptKeysForEntry(entry).apiKey;
				} catch {
					callerApiKey = undefined;
				}
				if (!callerApiKey) return res.json([]);
				const callerEmail = normalizeEmail(
					entry.email ||
						(identity.emailVerified ? identity.email : "")
				);
				const callerFingerprint = encryptionKey
					? secretFingerprint(callerApiKey, encryptionKey)
					: null;
				const buyers = Array.isArray(model.buyers) ? model.buyers : [];
				const owns = buyers.some((buyer) => {
					if (
						callerFingerprint &&
						buyer.apiKeyFingerprint === callerFingerprint
					) {
						return true;
					}
					if (
						callerEmail &&
						normalizeEmail(buyer.email) === callerEmail
					) {
						return true;
					}
					if (buyer.apiKey) {
						if (buyer.apiKey === callerApiKey) return true;
						if (isEncrypted(buyer.apiKey)) {
							try {
								const legacy = decryptSecret(buyer.apiKey, {
									key: encryptionKey,
									aad: `buyer:${modelId}:apiKey`,
									allowLegacyPlaintext,
								});
								if (legacy === callerApiKey) return true;
							} catch {
								return false;
							}
						}
					}
					return false;
				});
				return res.json(owns ? [{ owned: true }] : []);
			}
			const model = await ModelDetails.findOne(
				{ model_id: modelId },
				{ buyers: 1 }
			);
			if (!model) {
				return sendError(res, 404, "Model not found");
			}
			const buyers = Array.isArray(model.buyers) ? model.buyers : [];
			return res.json(buyers.map(() => ({ owned: true })));
		} catch (error) {
			logRouteError(req, "Error fetching buyers", error);
			return sendError(res, 500, "Internal server error");
		}
	});

	app.get(
		"/api/internal/buyer-credentials/:model_id",
		requireMlServiceToken,
		async (req, res) => {
			if (!UserDetails) return dbUnavailable(res, "Customers");
			if (!ModelDetails) return dbUnavailable(res, "Models");
			const modelId = Number(req.params.model_id);
			if (!Number.isInteger(modelId) || modelId <= 0) {
				return sendError(res, 400, "Invalid model id");
			}
			try {
				const model = await ModelDetails.findOne(
					{ model_id: modelId },
					{ buyers: 1 }
				);
				if (!model) {
					return sendError(res, 404, "Model not found");
				}
				const buyers = Array.isArray(model.buyers) ? model.buyers : [];
				const resolved = [];
				const unresolved = [];
				for (let index = 0; index < buyers.length; index += 1) {
					const buyer = buyers[index] || {};
					try {
						const match = await resolveBuyerUserEntry(buyer, modelId);
						if (!match) {
							unresolved.push({
								index,
								reason: "Buyer keys could not be resolved",
							});
							continue;
						}
						resolved.push({
							index,
							userId: match.userId,
							email: match.email,
							apiKey: match.apiKey,
							apiSecretKey: match.apiSecretKey,
						});
					} catch {
						unresolved.push({
							index,
							reason: "Buyer keys could not be decrypted",
						});
					}
				}
				res.setHeader("Cache-Control", "no-store");
				return res.json({ modelId, buyers: resolved, unresolved });
			} catch (error) {
				logRouteError(req, "Error resolving buyer credentials", error);
				return sendError(res, 500, "Internal Server Error");
			}
		}
	);

	const alpacaRouter = createAlpacaRouter({
		config: cfg,
		resolveUserKeys,
		alpacaFactory: clientFactory,
		fetchImpl,
		logger: log,
	});
	app.use("/api/alpaca", requireAuth, alpacaRouter);

	const sentimentService = createSentimentService({
		config: cfg,
		fetchImpl,
		logger: log,
	});
	const marketRouter = createMarketRouter({
		config: cfg,
		fetchImpl,
		logger: log,
		sentimentService,
	});
	app.use("/api/market", requireAuth, marketRouter);

	const dashboardCacheEnabled =
		cfg.nodeEnv === "production" || cfg.dashboardCache === true;
	const dashboardBackgroundEnabled = cfg.nodeEnv === "production";
	const DASHBOARD_FRESH_MS = 15000;
	const DASHBOARD_STALE_MS = 30000;
	const DASHBOARD_REFRESH_MS = 5000;
	const DASHBOARD_IDLE_MS = 24 * 60 * 60 * 1000;
	const dashboardSnapshots = new Map();

	const clearDashboardTimer = (snapshot) => {
		if (snapshot?.timer) {
			clearTimeout(snapshot.timer);
			snapshot.timer = null;
		}
	};

	const deleteDashboardSnapshot = (sub) => {
		if (!sub) return;
		const snapshot = dashboardSnapshots.get(sub);
		clearDashboardTimer(snapshot);
		dashboardSnapshots.delete(sub);
	};

	const collectDashboardData = async ({ keys, requestId, symbol = "SPY" }) => {
		const errors = {};
		const client = keys
			? clientFactory({
					keyId: keys.apiKey,
					secretKey: keys.apiSecretKey,
					paper: cfg.alpacaPaper !== false,
			  })
			: null;
		const fetchAlpaca = (loader) =>
			Promise.resolve()
				.then(loader)
				.then((data) => ({ data }))
				.catch((error) => {
					const status = error?.response?.status ?? error?.status;
					log.warn("Alpaca request failed", {
						requestId,
						status:
							typeof status === "number" ? status : undefined,
					});
					return { error: "Alpaca request failed" };
				});
		const missingKeysError = "Alpaca keys are required";
		const sentimentPromise = sentimentService
			.getSentiment(symbol)
			.then((summary) => ({ summary }))
			.catch((error) => ({
				error:
					error?.publicMessage ||
					error?.message ||
					"Sentiment request failed",
			}));
		const [
			accountResult,
			clockResult,
			historyResult,
			activitiesResult,
			sentimentResult,
		] = await Promise.all([
			client
				? fetchAlpaca(() => client.getAccount())
				: { error: missingKeysError },
			client
				? fetchAlpaca(() => client.getClock())
				: { error: missingKeysError },
			client
				? fetchAlpaca(() =>
						client.getPortfolioHistory({
							period: "1M",
							timeframe: "1D",
						})
				  )
				: { error: missingKeysError },
			client
				? fetchAlpaca(() =>
						client.getAccountActivities({
							activityTypes: "FILL",
							pageSize: 5,
							direction: "desc",
						})
				  )
				: { error: missingKeysError },
			sentimentPromise,
		]);
		if (accountResult.error) errors.account = accountResult.error;
		if (clockResult.error) errors.clock = clockResult.error;
		if (historyResult.error)
			errors.portfolioHistory = historyResult.error;
		if (activitiesResult.error)
			errors.activities = activitiesResult.error;
		if (sentimentResult.error)
			errors.sentiment = sentimentResult.error;
		const sentimentSummary = sentimentResult.summary ?? null;
		return {
			success: true,
			account: accountResult.data ?? null,
			clock: clockResult.data ?? null,
			portfolioHistory: historyResult.data ?? null,
			activities: Array.isArray(activitiesResult.data)
				? activitiesResult.data
				: activitiesResult.data ?? null,
			sentiment:
				typeof sentimentSummary?.score === "number"
					? sentimentSummary.score
					: null,
			sentimentMeta: sentimentSummary,
			errors,
		};
	};

	const scheduleDashboardRefresh = (sub) => {
		if (!dashboardBackgroundEnabled) return;
		const snapshot = dashboardSnapshots.get(sub);
		if (!snapshot || snapshot.timer) return;
		const timer = setTimeout(async () => {
			snapshot.timer = null;
			const current = dashboardSnapshots.get(sub);
			if (!current) return;
			if (Date.now() - current.lastAccess > DASHBOARD_IDLE_MS) {
				dashboardSnapshots.delete(sub);
				return;
			}
			if (!current.refreshing) {
				current.refreshing = true;
				try {
					const payload = await collectDashboardData({
						keys: current.keys,
						requestId: undefined,
					});
					current.payload = payload;
					current.fetchedAt = Date.now();
				} catch {
					// Keep serving the last successful live snapshot.
				} finally {
					current.refreshing = false;
				}
			}
			scheduleDashboardRefresh(sub);
		}, DASHBOARD_REFRESH_MS);
		if (typeof timer.unref === "function") timer.unref();
		snapshot.timer = timer;
	};

	app.post("/api/dashboard", requireAuth, async (req, res) => {
		if (!UserDetails) return dbUnavailable(res, "Customers");
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		if (!authMode || !identity) {
			return sendUnauthorized(res, null, 'Bearer realm="api"');
		}
		const body =
			req.body && typeof req.body === "object" && !Array.isArray(req.body)
				? req.body
				: {};
		const normalizedBodyEmail = normalizeEmail(body.email);
		if (
			body.email &&
			identity.email &&
			normalizedBodyEmail !== normalizeEmail(identity.email)
		) {
			return res.status(403).json({ error: "Email mismatch" });
		}
		if (identity.email && !identity.emailVerified) {
			return res.status(403).json({ error: "Email not verified" });
		}

		const requestedSymbol =
			typeof body.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
		const symbol = requestedSymbol || "SPY";
		if (!DASHBOARD_SYMBOL_PATTERN.test(symbol)) {
			return sendError(res, 400, "Invalid symbol");
		}
		const useDashboardSnapshot = dashboardCacheEnabled && symbol === "SPY";

		const dashboardStartedAt = performance.now();
		const cached = useDashboardSnapshot
			? dashboardSnapshots.get(identity.sub)
			: null;
		if (cached) {
			const age = Date.now() - cached.fetchedAt;
			if (age <= DASHBOARD_FRESH_MS || age <= DASHBOARD_STALE_MS) {
				cached.lastAccess = Date.now();
				if (age > DASHBOARD_FRESH_MS) {
					scheduleDashboardRefresh(identity.sub);
				}
				res.setHeader(
					"Server-Timing",
					`cache;dur=${Math.round(
						performance.now() - dashboardStartedAt
					)}`
				);
				res.setHeader(
					"X-Dashboard-Cache",
					age <= DASHBOARD_FRESH_MS ? "HIT" : "STALE"
				);
				return res.json(cached.payload);
			}
			deleteDashboardSnapshot(identity.sub);
		}

		try {
			const synced = await syncAuth0Identity(identity, body);
			if (synced.status === 401) {
				return sendUnauthorized(res, null, 'Bearer realm="api"');
			}
			if (synced.status !== 200) {
				return sendError(res, synced.status, synced.body.error);
			}
			const authFinishedAt = performance.now();
			let keys = null;
			if (synced.entry?.apiKey && synced.entry?.apiSecretKey) {
				try {
					const decrypted = decryptKeysForEntry(synced.entry);
					if (decrypted.apiKey && decrypted.apiSecretKey) {
						keys = decrypted;
					}
				} catch {
					log.warn("Alpaca key decryption failed", {
						requestId: req.requestId,
					});
				}
			}
			const payload = await collectDashboardData({
				keys,
				requestId: req.requestId,
				symbol,
			});
			if (useDashboardSnapshot) {
				const snapshot = {
					payload,
					keys,
					fetchedAt: Date.now(),
					lastAccess: Date.now(),
					refreshing: false,
					timer: null,
				};
				dashboardSnapshots.set(identity.sub, snapshot);
				scheduleDashboardRefresh(identity.sub);
			}
			const dataFinishedAt = performance.now();
			res.setHeader(
				"Server-Timing",
				`auth;dur=${Math.round(
					authFinishedAt - dashboardStartedAt
				)}, upstream;dur=${Math.round(
					dataFinishedAt - authFinishedAt
				)}, total;dur=${Math.round(
					dataFinishedAt - dashboardStartedAt
				)}`
			);
			return res.json(payload);
		} catch (error) {
			logRouteError(req, "Error loading dashboard", error);
			return sendError(res, 500, "Internal Server Error");
		}
	});

	app.get("/fetchAlpacaData", requireAuth, async (req, res) => {
		const identity = getIdentity(req);
		const authMode = cfg.authRequired || Boolean(identity);
		try {
			if (authMode) {
				if (!identity) {
					return sendUnauthorized(res, null, 'Bearer realm="api"');
				}
				const resolved = await resolveUserKeys(identity);
				if (!resolved || !resolved.keys) {
					return sendError(res, 409, "Alpaca keys are required");
				}
				const client = clientFactory({
					keyId: resolved.keys.apiKey,
					secretKey: resolved.keys.apiSecretKey,
					paper: cfg.alpacaPaper !== false,
				});
				try {
					const data = await client.getAccount();
					return res.json(data);
				} catch (error) {
					const status = error?.response?.status ?? error?.status;
					log.warn("Alpaca request failed", {
						requestId: req.requestId,
						status: typeof status === "number" ? status : undefined,
					});
					return sendError(res, 502, "Alpaca request failed");
				}
			}
			if (!alpaca) {
				return sendError(res, 503, "Alpaca credentials are not configured");
			}
			try {
				const data = await alpaca.getAccount();
				return res.json(data);
			} catch (error) {
				logRouteError(req, "Error fetching data from Alpaca API", error);
				return sendError(res, 500, "Internal Server Error");
			}
		} catch (error) {
			logRouteError(req, "Error fetching data from Alpaca API", error);
			return sendError(res, 500, "Internal Server Error");
		}
	});

	app.get("/news", async (req, res) => {
		if (!cfg.apcaKeyId || !cfg.apcaSecretKey) {
			return sendError(
				res,
				503,
				"Alpaca data credentials are not configured"
			);
		}
		const cacheKey = "news";
		const cacheHit = newsCache.has(cacheKey);
		const options = {
			method: "GET",
			headers: {
				"APCA-API-KEY-ID": cfg.apcaKeyId,
				"APCA-API-SECRET-KEY": cfg.apcaSecretKey,
			},
			signal: AbortSignal.timeout(
				Number(cfg.upstreamTimeoutMs) > 0
					? Number(cfg.upstreamTimeoutMs)
					: 8000
			),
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
				return sendError(
					res,
					error.upstreamStatus,
					"Upstream news request failed"
				);
			}
			logRouteError(req, "Error fetching news", error);
			return sendError(res, 500, "Server error");
		}
	});

	app.use((req, res) => {
		sendError(res, 404, "Not Found");
	});

	app.use(authErrorHandler);

	app.use((err, req, res, next) => {
		if (res.headersSent) return next(err);
		if (err?.type === "entity.too.large" || err?.status === 413) {
			log.warn("Payload too large", {
				requestId: req.requestId,
				status: 413,
			});
			return sendError(res, 413, "Payload Too Large");
		}
		if (err?.type === "entity.parse.failed") {
			log.warn("Invalid JSON body", {
				requestId: req.requestId,
				status: 400,
			});
			return sendError(res, 400, "Invalid JSON");
		}
		logRouteError(req, "Unhandled error", err);
		return sendError(res, 500, "Internal Server Error");
	});

	return app;
}
