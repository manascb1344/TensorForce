import { parseEncryptionKey } from "./crypto.js";

const parseBool = (value, fallback) => {
	if (value === undefined || value === null || value === "") return fallback;
	const normalized = String(value).trim().toLowerCase();
	if (["1", "true", "yes", "on"].includes(normalized)) return true;
	if (["0", "false", "no", "off"].includes(normalized)) return false;
	return fallback;
};

const parseNumber = (value, fallback) => {
	if (value === undefined || value === null || value === "") return fallback;
	const parsed = Number(value);
	return Number.isFinite(parsed) ? parsed : fallback;
};

const defaultIssuerForDomain = (domain) => {
	if (!domain) return "";
	const trimmed = domain.trim().replace(/\/+$/, "");
	if (/^https?:\/\//i.test(trimmed)) return `${trimmed}/`;
	return `https://${trimmed}/`;
};

const validateEncryptionKey = (raw) => {
	if (Buffer.isBuffer(raw)) {
		if (raw.length !== 32) throw new Error("Invalid encryption key");
		return;
	}
	parseEncryptionKey(raw);
};

export function getConfig(env = process.env) {
	const nodeEnv = env.NODE_ENV || "development";
	const corsRaw = env.CORS_ORIGINS || env.CORS_ORIGIN || "";
	const auth0Domain = (env.AUTH0_DOMAIN || "").trim();
	const auth0Issuer = (env.AUTH0_ISSUER || "").trim();
	const authRequired = nodeEnv === "production" || env.AUTH_REQUIRED === "true";
	const allowLegacyDefault = nodeEnv !== "production";
	return {
		nodeEnv,
		port: parseNumber(env.PORT, 5000),
		corsOrigins: corsRaw
			.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
		mongoUri: env.MONGODB_URI || "",
		modelsUri: env.MONGODB_MODELS_URI || "",
		authRequired,
		auth0Domain,
		auth0Audience: (env.AUTH0_AUDIENCE || "").trim(),
		auth0Issuer: auth0Issuer || defaultIssuerForDomain(auth0Domain),
		auth0JwksUri: (env.AUTH0_JWKS_URI || "").trim(),
		auth0ClaimNamespace: (env.AUTH0_CLAIM_NAMESPACE || "").trim(),
		apiKeyEncryptionKey: (env.API_KEY_ENCRYPTION_KEY || "").trim(),
		keyId: (env.API_KEY_ENCRYPTION_KEY_ID || "v1").trim() || "v1",
		allowLegacyPlaintextKeys: parseBool(
			env.ALLOW_LEGACY_PLAINTEXT_KEYS,
			allowLegacyDefault
		),
		alpacaPaper: parseBool(env.ALPACA_PAPER, true),
		mlServiceToken: (env.ML_SERVICE_TOKEN || "").trim(),
		alpacaKeyId: env.ALPACA_API_KEY || "",
		alpacaSecretKey: env.ALPACA_API_SECRET || "",
		apcaKeyId: env.APCA_API_KEY_ID || env.ALPACA_API_KEY || "",
		apcaSecretKey: env.APCA_API_SECRET_KEY || env.ALPACA_API_SECRET || "",
		finnhubApiKey: (env.FINNHUB_API_KEY || "").trim(),
		fmpApiKey: (env.FMP_API_KEY || "").trim(),
		upstreamTimeoutMs: parseNumber(env.UPSTREAM_TIMEOUT_MS, 8000),
		marketCacheTtlMs: parseNumber(env.MARKET_CACHE_TTL_MS, 30000),
		logLevel: (env.LOG_LEVEL || "info").toLowerCase(),
		logBodies: parseBool(env.LOG_BODIES, false),
		metricsEnabled: parseBool(env.METRICS_ENABLED, true),
		cacheTtlMs: parseNumber(env.CACHE_TTL_MS, 30000),
		cacheMaxEntries: parseNumber(env.CACHE_MAX_ENTRIES, 200),
		newsCacheTtlMs: parseNumber(env.NEWS_CACHE_TTL_MS, 60000),
		bodyLimit: env.BODY_LIMIT || "100kb",
		shutdownTimeoutMs: parseNumber(env.SHUTDOWN_TIMEOUT_MS, 10000),
		mongoServerSelectionTimeoutMs: parseNumber(
			env.MONGO_SERVER_SELECTION_TIMEOUT_MS,
			10000
		),
		mongoMaxPoolSize: parseNumber(env.MONGO_MAX_POOL_SIZE, 10),
	};
}

export function validateConfig(config = {}) {
	const nodeEnv = config.nodeEnv || "development";
	if (nodeEnv !== "production") return;

	const problems = [];
	if (!config.auth0Domain) {
		problems.push("AUTH0_DOMAIN is required in production");
	}
	if (!config.auth0Audience) {
		problems.push("AUTH0_AUDIENCE is required in production");
	}
	if (!config.apiKeyEncryptionKey) {
		problems.push("API_KEY_ENCRYPTION_KEY is required in production");
	} else {
		try {
			validateEncryptionKey(config.apiKeyEncryptionKey);
		} catch {
			problems.push(
				"API_KEY_ENCRYPTION_KEY must be a 32-byte base64 or 64-hex value"
			);
		}
	}
	const corsOrigins = Array.isArray(config.corsOrigins)
		? config.corsOrigins.filter(Boolean)
		: [];
	if (corsOrigins.length === 0) {
		problems.push("CORS_ORIGINS must contain at least one origin in production");
	}
	if (problems.length > 0) {
		throw new Error(`Invalid configuration: ${problems.join("; ")}`);
	}
}
