import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(testDir, "..");
const envExamplePath = path.resolve(srcRoot, "../..", ".env.example");

const DOCUMENTED_VITE_VARS = [
	"VITE_API_BASE_URL",
	"VITE_AUTH0_DOMAIN",
	"VITE_AUTH0_CLIENT_ID",
	"VITE_AUTH0_AUDIENCE",
	"VITE_AUTH0_SCOPE",
	"VITE_EMAILJS_SERVICE_ID",
	"VITE_EMAILJS_TEMPLATE_ID",
	"VITE_EMAILJS_PUBLIC_KEY",
];

const LEGACY_VITE_ALIASES = [
	["VITE", "BACKEND_URL"].join("_"),
	["VITE", "SENTIMENT_URL"].join("_"),
	["VITE", "FINNHUB_TOKEN"].join("_"),
	["VITE", "FMP_KEY"].join("_"),
];

const FALLBACK_HOSTS = [
	["tensorforce-backend", "onrender", "com"].join("."),
	["localhost", "5050"].join(":"),
	["finnhub", "io"].join("."),
	["financialmodelingprep", "com"].join("."),
];

async function loadConfig(env = {}) {
	vi.unstubAllEnvs();
	for (const key of DOCUMENTED_VITE_VARS) {
		vi.stubEnv(key, undefined);
	}
	for (const [key, value] of Object.entries(env)) {
		vi.stubEnv(key, value);
	}
	vi.resetModules();
	return import("../config.js");
}

function walkSource(dir) {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (entry.name === "test") return [];
			return walkSource(fullPath);
		}
		return /\.(js|jsx)$/.test(entry.name) ? [fullPath] : [];
	});
}

describe("WebD env config contract", () => {
	beforeEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	it("exports documented env values and strips trailing slashes from backendUrl", async () => {
		const config = await loadConfig({
			VITE_API_BASE_URL: "https://api.example.com///",
			VITE_AUTH0_DOMAIN: "tenant.example.com",
			VITE_AUTH0_CLIENT_ID: "client-123",
			VITE_AUTH0_AUDIENCE: "https://tensorforce-api",
			VITE_AUTH0_SCOPE: "openid profile email read:keys",
			VITE_EMAILJS_SERVICE_ID: "service-1",
			VITE_EMAILJS_TEMPLATE_ID: "template-1",
			VITE_EMAILJS_PUBLIC_KEY: "public-1",
		});

		expect(config.backendUrl).toBe("https://api.example.com");
		expect(config.API_BASE_URL).toBe("https://api.example.com");
		expect(config.config.backendUrl).toBe("https://api.example.com");
		expect(config.auth0Domain).toBe("tenant.example.com");
		expect(config.auth0ClientId).toBe("client-123");
		expect(config.auth0Audience).toBe("https://tensorforce-api");
		expect(config.auth0Scope).toBe("openid profile email read:keys");
		expect(config.emailjs).toEqual({
			serviceId: "service-1",
			templateId: "template-1",
			publicKey: "public-1",
		});
		expect(config.config.emailjs).toEqual(config.emailjs);
	});

	it("uses an empty backendUrl and no fallback config when env vars are unset", async () => {
		const config = await loadConfig();

		expect(config.backendUrl).toBe("");
		expect(config.API_BASE_URL).toBe("");
		expect(config.config.backendUrl).toBe("");
		expect(config.auth0Domain).toBe("");
		expect(config.auth0ClientId).toBe("");
		expect(config.auth0Audience).toBe("");
		expect(config.auth0Scope).toBe("openid profile email");
		expect(config.emailjs).toEqual({
			serviceId: "",
			templateId: "",
			publicKey: "",
		});

		for (const field of [
			"sentimentUrl",
			"finnhubToken",
			"fmpKey",
			"baseUrls",
			"alpacaKey",
			"alpacaSecret",
		]) {
			expect(config[field]).toBeUndefined();
			expect(config.config).not.toHaveProperty(field);
		}
		expect(config.SENTIMENT_API_URL).toBeUndefined();
	});

	it("ignores undocumented legacy env aliases", async () => {
		const legacyEnv = {
			[["VITE", "BACKEND_URL"].join("_")]: "https://legacy.example.com/",
			[["VITE", "SENTIMENT_URL"].join("_")]:
				"https://legacy-sentiment.example.com",
			[["VITE", "FINNHUB_TOKEN"].join("_")]: "legacy-token",
			[["VITE", "FMP_KEY"].join("_")]: "legacy-fmp",
		};
		const config = await loadConfig(legacyEnv);

		expect(config.backendUrl).toBe("");
		expect(config.sentimentUrl).toBeUndefined();
		expect(config.finnhubToken).toBeUndefined();
		expect(config.fmpKey).toBeUndefined();
	});

	it("reads only documented VITE variables and has no fallback literals in source", () => {
		const envExample = fs.readFileSync(envExamplePath, "utf8");
		const documented = new Set(
			envExample
				.split(/\r?\n/)
				.map((line) => line.trim())
				.filter((line) => line && !line.startsWith("#"))
				.map((line) => line.split("=")[0].trim())
				.filter((name) => name.startsWith("VITE_"))
		);
		for (const name of DOCUMENTED_VITE_VARS) {
			expect(documented.has(name)).toBe(true);
		}

		const reads = new Set();
		const offenders = [];
		for (const file of walkSource(srcRoot)) {
			const content = fs.readFileSync(file, "utf8");
			const relative = path.relative(srcRoot, file);
			for (const match of content.matchAll(
				/(?:import\.meta\.env|\benv)\.(VITE_[A-Z0-9_]+)/g
			)) {
				reads.add(match[1]);
			}
			for (const alias of LEGACY_VITE_ALIASES) {
				if (content.includes(alias)) {
					offenders.push(`${relative} reads legacy ${alias}`);
				}
			}
			for (const host of FALLBACK_HOSTS) {
				if (content.includes(host)) {
					offenders.push(`${relative} contains fallback host ${host}`);
				}
			}
		}

		expect([...reads].sort()).toEqual([...DOCUMENTED_VITE_VARS].sort());
		expect([...reads].filter((name) => !documented.has(name))).toEqual([]);
		expect(offenders).toEqual([]);
	});
});
