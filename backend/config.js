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

export function getConfig(env = process.env) {
	const corsRaw = env.CORS_ORIGINS || env.CORS_ORIGIN || "";
	return {
		nodeEnv: env.NODE_ENV || "development",
		port: parseNumber(env.PORT, 5000),
		corsOrigins: corsRaw
			.split(",")
			.map((origin) => origin.trim())
			.filter(Boolean),
		mongoUri: env.MONGODB_URI || "",
		modelsUri: env.MONGODB_MODELS_URI || "",
		alpacaKeyId: env.ALPACA_API_KEY || env.VITE_KEY_ID || "",
		alpacaSecretKey: env.ALPACA_API_SECRET || env.VITE_SECRET_KEY || "",
		apcaKeyId:
			env.APCA_API_KEY_ID || env.VITE_APCA_API_KEY_ID || env.ALPACA_API_KEY || "",
		apcaSecretKey:
			env.APCA_API_SECRET_KEY ||
			env.VITE_APCA_API_SECRET_KEY ||
			env.ALPACA_API_SECRET ||
			"",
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
