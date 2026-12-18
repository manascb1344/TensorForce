import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function loadConfig(env) {
	vi.unstubAllEnvs();
	Object.entries(env).forEach(([key, value]) => vi.stubEnv(key, value));
	vi.resetModules();
	return import("../config.js");
}

describe("auth config", () => {
	beforeEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	it("defaults audience to empty and scope to openid profile email", async () => {
		const config = await loadConfig({
			VITE_AUTH0_AUDIENCE: "",
			VITE_AUTH0_SCOPE: "",
		});

		expect(config.auth0Audience).toBe("");
		expect(config.auth0Scope).toBe("openid profile email");
		expect(config.AUTH0_AUDIENCE).toBe("");
		expect(config.AUTH0_SCOPE).toBe("openid profile email");
		expect(config.config.auth0Audience).toBe("");
		expect(config.config.auth0Scope).toBe("openid profile email");
	});

	it("reads audience and scope from VITE_ env vars", async () => {
		const config = await loadConfig({
			VITE_AUTH0_AUDIENCE: "https://tensorforce-api",
			VITE_AUTH0_SCOPE: "openid profile email read:keys",
		});

		expect(config.auth0Audience).toBe("https://tensorforce-api");
		expect(config.auth0Scope).toBe("openid profile email read:keys");
		expect(config.AUTH0_AUDIENCE).toBe("https://tensorforce-api");
		expect(config.AUTH0_SCOPE).toBe("openid profile email read:keys");
	});

	it("builds authorization params including audience and scope", async () => {
		const config = await loadConfig({
			VITE_AUTH0_AUDIENCE: "https://tensorforce-api",
			VITE_AUTH0_SCOPE: "openid profile email read:keys",
		});

		expect(
			config.buildAuth0AuthorizationParams("https://app.example.com")
		).toEqual({
			redirect_uri: "https://app.example.com",
			audience: "https://tensorforce-api",
			scope: "openid profile email read:keys",
		});
	});

	it("omits audience when empty", async () => {
		const config = await loadConfig({
			VITE_AUTH0_AUDIENCE: "",
			VITE_AUTH0_SCOPE: "",
		});

		const params = config.buildAuth0AuthorizationParams(
			"http://localhost:5173"
		);
		expect(params).toEqual({
			redirect_uri: "http://localhost:5173",
			scope: "openid profile email",
		});
		expect("audience" in params).toBe(false);
	});

	it("does not expose private market provider configuration", async () => {
		const config = await loadConfig({});

		expect(config.sentimentUrl).toBeUndefined();
		expect(config.finnhubToken).toBeUndefined();
		expect(config.fmpKey).toBeUndefined();
		expect(config.baseUrls).toBeUndefined();
		expect(config.SENTIMENT_API_URL).toBeUndefined();
		expect(config.config.sentimentUrl).toBeUndefined();
		expect(config.config.finnhubToken).toBeUndefined();
		expect(config.config.fmpKey).toBeUndefined();
		expect(config.config.baseUrls).toBeUndefined();
	});
});
