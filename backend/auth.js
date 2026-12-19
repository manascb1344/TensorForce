import { auth } from "express-oauth2-jwt-bearer";
import { sendError } from "./error-response.js";

const normalizeClaimNamespace = (value) =>
	typeof value === "string" ? value.trim().replace(/\/+$/, "") : "";

const defaultIssuerForDomain = (domain) => {
	if (!domain) return "";
	const trimmed = String(domain).trim().replace(/\/+$/, "");
	if (/^https?:\/\//i.test(trimmed)) return `${trimmed}/`;
	return `https://${trimmed}/`;
};

export const isAuthRequired = (config = {}) =>
	config.nodeEnv === "production" || config.authRequired === true;

const resolveIssuer = (config = {}) => {
	if (config.auth0Issuer) return config.auth0Issuer;
	return defaultIssuerForDomain(config.auth0Domain);
};

export function buildTokenVerifier(config = {}) {
	const audience = config.auth0Audience;
	const issuer = resolveIssuer(config);
	if (!audience || !issuer) return null;
	if (config.auth0JwksUri) {
		return auth({
			jwksUri: config.auth0JwksUri,
			issuer,
			audience,
		});
	}
	return auth({
		issuerBaseURL: issuer,
		audience,
	});
}

export const isAuthError = (error) => {
	if (!error || typeof error !== "object") return false;
	if (error.status === 401 || error.statusCode === 401) return true;
	if (
		[
			"UnauthorizedError",
			"InvalidTokenError",
			"InvalidRequestError",
			"InvalidProofError",
		].includes(error.name)
	) {
		return true;
	}
	if (
		error.code === "invalid_token" ||
		error.code === "invalid_request" ||
		error.code === "missing_bearer_token"
	) {
		return true;
	}
	return false;
};

const setChallengeHeaders = (res, error) => {
	const headers = error?.headers;
	if (!headers || typeof headers !== "object") return;
	for (const [name, value] of Object.entries(headers)) {
		if (value !== undefined && value !== null) {
			res.setHeader(name, value);
		}
	}
};

export const sendUnauthorized = (res, error, challenge) => {
	if (error) {
		setChallengeHeaders(res, error);
	} else if (challenge) {
		res.setHeader("WWW-Authenticate", challenge);
	}
	return sendError(res, 401, "Unauthorized");
};

export function createAuthMiddleware(config = {}) {
	const authRequired = isAuthRequired(config);
	const claimNamespace = normalizeClaimNamespace(config.auth0ClaimNamespace);
	const verifier = authRequired
		? buildTokenVerifier(config)
		: (() => {
				try {
					return buildTokenVerifier(config);
				} catch {
					return null;
				}
		  })();
	if (authRequired && !verifier) {
		throw new Error(
			"Auth0 configuration is required when authentication is enforced"
		);
	}

	return function requireAuth(req, res, next) {
		req.auth0ClaimNamespace = claimNamespace;
		const authorization = req.headers?.authorization;
		const hasAuthorization =
			typeof authorization === "string" && authorization.trim().length > 0;
		if (!hasAuthorization) {
			if (authRequired) {
				return sendUnauthorized(res, null, 'Bearer realm="api"');
			}
			return next();
		}
		if (!verifier) {
			return sendUnauthorized(res, null, 'Bearer realm="api"');
		}
		verifier(req, res, (error) => {
			if (error) {
				if (isAuthError(error) || authRequired) {
					return sendUnauthorized(res, error);
				}
				return next(error);
			}
			return next();
		});
	};
}

export const requireAuth = createAuthMiddleware;

export function authErrorHandler(error, req, res, next) {
	if (!isAuthError(error)) return next(error);
	return sendUnauthorized(res, error);
}

export function getIdentity(req) {
	const payload = req?.auth?.payload;
	if (
		!payload ||
		typeof payload !== "object" ||
		typeof payload.sub !== "string" ||
		payload.sub.length === 0
	) {
		return null;
	}
	const namespace = normalizeClaimNamespace(req?.auth0ClaimNamespace);
	const readClaim = (name) => {
		if (namespace) {
			const namespaced = payload[`${namespace}/${name}`];
			if (namespaced !== undefined && namespaced !== null) return namespaced;
		}
		return payload[name];
	};
	const scopes =
		typeof payload.scope === "string"
			? payload.scope.split(/\s+/).filter(Boolean)
			: Array.isArray(payload.scopes)
			? payload.scopes.filter((scope) => typeof scope === "string")
			: [];
	const email = readClaim("email");
	const identity = {
		sub: payload.sub,
		emailVerified: readClaim("email_verified") !== false,
		scopes,
	};
	if (typeof email === "string" && email.trim().length > 0) {
		identity.email = email.trim();
	}
	return identity;
}
