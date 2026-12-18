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

export const backendUrl = stripTrailingSlash(
	env.VITE_API_BASE_URL ||
		env.VITE_BACKEND_URL ||
		"https://tensorforce-backend.onrender.com"
);

export const emailjs = {
	serviceId: env.VITE_EMAILJS_SERVICE_ID || "",
	templateId: env.VITE_EMAILJS_TEMPLATE_ID || "",
	publicKey: env.VITE_EMAILJS_PUBLIC_KEY || "",
};

export const API_BASE_URL = backendUrl;
export const AUTH0_DOMAIN = auth0Domain;
export const AUTH0_CLIENT_ID = auth0ClientId;
export const AUTH0_AUDIENCE = auth0Audience;
export const AUTH0_SCOPE = auth0Scope;
export const config = {
	auth0Domain,
	auth0ClientId,
	auth0Audience,
	auth0Scope,
	backendUrl,
	emailjs,
};

export default config;
