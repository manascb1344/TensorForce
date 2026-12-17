export function getConfig(env = process.env) {
	const corsRaw = env.CORS_ORIGINS || env.CORS_ORIGIN || "";
	return {
		nodeEnv: env.NODE_ENV || "development",
		port: Number(env.PORT) || 5000,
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
	};
}
