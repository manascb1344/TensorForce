const env = import.meta.env || {};

const stripTrailingSlash = (url) => String(url || "").replace(/\/+$/, "");

export const auth0Domain = env.VITE_AUTH0_DOMAIN || "";
export const auth0ClientId = env.VITE_AUTH0_CLIENT_ID || "";
export const auth0Audience = String(env.VITE_AUTH0_AUDIENCE || "").trim();
export const auth0Scope =
	String(env.VITE_AUTH0_SCOPE || "").trim() || "openid profile email";

export const buildAuth0AuthorizationParams = (redirectUri) => {
	const params = {
		redirect_uri: redirectUri,
		scope: auth0Scope,
	};
	if (auth0Audience) {
		params.audience = auth0Audience;
	}
	return params;
};

export const alpacaKey = env.VITE_ALPACA_API_KEY || "";
export const alpacaSecret = env.VITE_ALPACA_API_SECRET || "";

export const backendUrl = stripTrailingSlash(
	env.VITE_API_BASE_URL ||
		env.VITE_BACKEND_URL ||
		"https://tensorforce-backend.onrender.com"
);

export const sentimentUrl =
	env.VITE_SENTIMENT_API_URL ||
	env.VITE_SENTIMENT_URL ||
	"http://localhost:5050/get_sentiment";

export const finnhubToken =
	env.VITE_FINNHUB_API_KEY || env.VITE_FINNHUB_TOKEN || "";

export const fmpKey = env.VITE_FMP_API_KEY || env.VITE_FMP_KEY || "";

export const emailjs = {
	serviceId: env.VITE_EMAILJS_SERVICE_ID || "",
	templateId: env.VITE_EMAILJS_TEMPLATE_ID || "",
	publicKey: env.VITE_EMAILJS_PUBLIC_KEY || "",
};

export const baseUrls = {
	alpacaTrading: "https://paper-api.alpaca.markets",
	alpacaData: "https://data.alpaca.markets",
	finnhub: "https://finnhub.io/api/v1",
	fmp: "https://financialmodelingprep.com/api",
};

export const API_BASE_URL = backendUrl;
export const SENTIMENT_API_URL = sentimentUrl;
export const AUTH0_DOMAIN = auth0Domain;
export const AUTH0_CLIENT_ID = auth0ClientId;
export const AUTH0_AUDIENCE = auth0Audience;
export const AUTH0_SCOPE = auth0Scope;
export const ALPACA_API_KEY = alpacaKey;
export const ALPACA_API_SECRET = alpacaSecret;

export const alpacaHeaders = () => ({
	accept: "application/json",
	"APCA-API-KEY-ID": alpacaKey,
	"APCA-API-SECRET-KEY": alpacaSecret,
});

export const config = {
	auth0Domain,
	auth0ClientId,
	auth0Audience,
	auth0Scope,
	alpacaKey,
	alpacaSecret,
	backendUrl,
	sentimentUrl,
	finnhubToken,
	fmpKey,
	emailjs,
	baseUrls,
};

export default config;
