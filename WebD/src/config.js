const env = import.meta.env;

export const API_BASE_URL = (
	env.VITE_API_BASE_URL || "https://tensorforce-backend.onrender.com"
).replace(/\/$/, "");

export const SENTIMENT_API_URL =
	env.VITE_SENTIMENT_API_URL || "http://localhost:5050/get_sentiment";

export const AUTH0_DOMAIN = env.VITE_AUTH0_DOMAIN;
export const AUTH0_CLIENT_ID = env.VITE_AUTH0_CLIENT_ID;

export const ALPACA_API_KEY = env.VITE_ALPACA_API_KEY;
export const ALPACA_API_SECRET = env.VITE_ALPACA_API_SECRET;

export const alpacaHeaders = () => ({
	accept: "application/json",
	"APCA-API-KEY-ID": ALPACA_API_KEY,
	"APCA-API-SECRET-KEY": ALPACA_API_SECRET,
});
