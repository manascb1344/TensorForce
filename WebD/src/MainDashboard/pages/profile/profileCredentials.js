export const MAX_KEY_LENGTH = 512;
export const KEY_MASK = "••••••••";

export const deriveKeyStatus = (payload) => ({
	hasApiKey: payload?.hasApiKey === true,
	hasApiSecretKey: payload?.hasApiSecretKey === true,
});

export const describeSaveError = (error) => {
	const status = error?.status;
	if (status === 400) {
		return "Enter a valid Alpaca API key and secret and try again.";
	}
	if (status === 401) {
		return "Your session has expired. Sign in again to update credentials.";
	}
	if (status === 403) {
		return "You are not allowed to update these credentials.";
	}
	if (status === 404) {
		return "Your profile could not be found. Sign in again and try again.";
	}
	if (status === 503) {
		return "Credential storage is temporarily unavailable. Try again later.";
	}
	return error?.message || "Could not save credentials. Try again.";
};

export const validateCredentialDraft = (apiKey, apiSecretKey) => {
	if (!apiKey || !apiSecretKey) {
		return "Enter both an Alpaca API key and API secret.";
	}
	if (
		apiKey.length > MAX_KEY_LENGTH ||
		apiSecretKey.length > MAX_KEY_LENGTH
	) {
		return `API key and secret must be ${MAX_KEY_LENGTH} characters or fewer.`;
	}
	return null;
};

export const getInitials = (name) =>
	(name ?? "?")
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0].toUpperCase())
		.join("");
