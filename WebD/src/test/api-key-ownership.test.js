import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "../lib/api.js";
import {
	resetAuthTokenHandlers,
	setAuthTokenHandlers,
} from "../lib/authToken.js";

function mockResponse(body, { status = 200 } = {}) {
	const text =
		body === undefined
			? ""
			: typeof body === "string"
				? body
				: JSON.stringify(body);
	return {
		ok: status >= 200 && status < 300,
		status,
		text: vi.fn().mockResolvedValue(text),
	};
}

function headerValue(init, name) {
	const headers = init?.headers || {};
	const key = Object.keys(headers).find(
		(candidate) => candidate.toLowerCase() === name.toLowerCase()
	);
	return key ? headers[key] : undefined;
}

function installAuth({ token = "token-1" } = {}) {
	const getAccessTokenSilently = vi.fn().mockResolvedValue(token);
	const loginWithRedirect = vi.fn().mockResolvedValue(undefined);
	setAuthTokenHandlers({ getAccessTokenSilently, loginWithRedirect });
	return { getAccessTokenSilently, loginWithRedirect };
}

describe("owner-scoped key and buyer requests", () => {
	beforeEach(() => {
		resetAuthTokenHandlers();
		vi.clearAllMocks();
	});

	afterEach(() => {
		resetAuthTokenHandlers();
		vi.unstubAllGlobals();
	});

	it("updateKeys sends only apiKey and apiSecretKey with no email", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ message: "updated" }));
		vi.stubGlobal("fetch", fetchMock);

		await api.updateKeys({
			apiKey: "key-a",
			apiSecretKey: "secret-a",
		});

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url.endsWith("/api/updateKeys")).toBe(true);
		expect(init.method).toBe("PUT");
		const body = JSON.parse(init.body);
		expect(body).toEqual({ apiKey: "key-a", apiSecretKey: "secret-a" });
		expect(body).not.toHaveProperty("email");
		expect(headerValue(init, "Authorization")).toBe("Bearer token-1");
	});

	it("addBuyer called without a payload sends an empty object", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse({ message: "added" }));
		vi.stubGlobal("fetch", fetchMock);

		await api.addBuyer(7);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0];
		expect(url.endsWith("/api/models/buyers/add/7")).toBe(true);
		expect(init.method).toBe("POST");
		const body = JSON.parse(init.body);
		expect(body).toEqual({});
		expect(body).not.toHaveProperty("apiKey");
		expect(body).not.toHaveProperty("apiSecretKey");
		expect(body).not.toHaveProperty("email");
	});

	it("getBuyers returns the safe caller-scoped ownership markers", async () => {
		installAuth();
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse([{ owned: true }]));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getBuyers(12)).resolves.toEqual([{ owned: true }]);
		const [url] = fetchMock.mock.calls[0];
		expect(url.endsWith("/api/models/buyers/12")).toBe(true);
	});

	it("getBuyers returns an empty array when ownership is absent", async () => {
		installAuth();
		const fetchMock = vi.fn().mockResolvedValue(mockResponse([]));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getBuyers(12)).resolves.toEqual([]);
	});

	it("getKeys resolves the safe boolean key status shape", async () => {
		installAuth();
		const body = {
			success: true,
			hasApiKey: true,
			hasApiSecretKey: false,
		};
		const fetchMock = vi.fn().mockResolvedValue(mockResponse(body));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getKeys("a@example.com")).resolves.toEqual(body);
		expect(
			fetchMock.mock.calls[0][0].endsWith("/api/keys/a%40example.com")
		).toBe(true);
	});

	it("surfaces a 401 without refreshing or logging in when no bearer was attached", async () => {
		const auth = installAuth({ token: null });
		const body = { error: "Unauthorized" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(body, { status: 401 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getBuyers(1)).rejects.toMatchObject({
			status: 401,
			data: body,
		});
		expect(
			headerValue(fetchMock.mock.calls[0][1], "Authorization")
		).toBeUndefined();
		expect(
			auth.getAccessTokenSilently.mock.calls.some(
				([options]) => options?.cacheMode === "off"
			)
		).toBe(false);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it("surfaces a 403 without refreshing or logging in", async () => {
		const auth = installAuth();
		const body = { error: "Forbidden" };
		const fetchMock = vi
			.fn()
			.mockResolvedValue(mockResponse(body, { status: 403 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(api.getKeys("a@example.com")).rejects.toMatchObject({
			status: 403,
			data: body,
		});
		expect(
			auth.getAccessTokenSilently.mock.calls.some(
				([options]) => options?.cacheMode === "off"
			)
		).toBe(false);
		expect(auth.loginWithRedirect).not.toHaveBeenCalled();
	});

	it.each([
		[400, { error: "Missing required fields" }],
		[404, { error: "User not found" }],
		[409, { error: "Buyer already exists." }],
		[503, { error: "Key encryption is not configured" }],
	])(
		"propagates status %s and its backend payload",
		async (status, body) => {
			installAuth();
			const fetchMock = vi
				.fn()
				.mockResolvedValue(mockResponse(body, { status }));
			vi.stubGlobal("fetch", fetchMock);

			await expect(
				api.updateKeys({ apiKey: "key-a", apiSecretKey: "secret-a" })
			).rejects.toMatchObject({
				status,
				data: body,
			});
		}
	);
});
