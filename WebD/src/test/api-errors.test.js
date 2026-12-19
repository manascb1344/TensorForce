import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@emailjs/browser", () => ({
	default: {
		sendForm: vi.fn().mockResolvedValue({ status: 200 }),
	},
}));

import { ApiError, request } from "../lib/api.js";

function mockResponse(body, { status = 200, headers = {} } = {}) {
	const text =
		body === undefined
			? ""
			: typeof body === "string"
				? body
				: JSON.stringify(body);
	const headerMap = new Map(
		Object.entries(headers).map(([key, value]) => [
			key.toLowerCase(),
			String(value),
		])
	);
	return {
		ok: status >= 200 && status < 300,
		status,
		headers: {
			get: vi.fn((name) => headerMap.get(String(name).toLowerCase()) ?? null),
		},
		text: vi.fn().mockResolvedValue(text),
	};
}

function abortError() {
	const error = new Error("Aborted");
	error.name = "AbortError";
	return error;
}

describe("ApiError and request hardening", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	it("constructs a canonical ApiError with every field present", () => {
		const error = new ApiError({
			message: "Bad request",
			status: 400,
			data: { error: "Bad request" },
			code: "INVALID",
			kind: "http",
			details: { field: "symbol" },
			requestId: "req-1",
			retryAfterMs: 1500,
			retryable: false,
			authExpired: true,
		});

		expect(error).toBeInstanceOf(Error);
		expect(error).toBeInstanceOf(ApiError);
		expect(error.name).toBe("ApiError");
		expect(error.message).toBe("Bad request");
		expect(error.status).toBe(400);
		expect(error.data).toEqual({ error: "Bad request" });
		expect(error.code).toBe("INVALID");
		expect(error.kind).toBe("http");
		expect(error.details).toEqual({ field: "symbol" });
		expect(error.requestId).toBe("req-1");
		expect(error.retryAfterMs).toBe(1500);
		expect(error.retryable).toBe(false);
		expect(error.authExpired).toBe(true);

		const minimal = new ApiError();
		for (const key of [
			"status",
			"data",
			"code",
			"kind",
			"details",
			"requestId",
			"retryAfterMs",
			"retryable",
			"authExpired",
		]) {
			expect(Object.prototype.hasOwnProperty.call(minimal, key)).toBe(true);
		}
		expect(minimal.status).toBeNull();
		expect(minimal.data).toBeNull();
		expect(minimal.retryable).toBe(false);
		expect(minimal.authExpired).toBe(false);
	});

	it.each([
		[{ message: "plain message" }, "plain message"],
		[{ error: "plain error" }, "plain error"],
		[{ error: { message: "nested error" } }, "nested error"],
		[{ msg: "short msg" }, "short msg"],
		[{ detail: "detail text" }, "detail text"],
		[{ details: "detail list" }, "detail list"],
		[{ error_description: "OAuth failure" }, "OAuth failure"],
		[{ "Error Message": "Invalid API KEY" }, "Invalid API KEY"],
		[
			{ success: false, message: "Invalid credentials" },
			"Invalid credentials",
		],
	])("extracts user-safe message from %j", async (body, expected) => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(mockResponse(body, { status: 400 }))
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(400);
		expect(error.message).toBe(expected);
		expect(error.data).toEqual(body);
	});

	it("rejects a 2xx success:false envelope with canonical metadata", async () => {
		const body = { success: false, message: "Rejected", code: "NOPE" };
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				mockResponse(body, {
					status: 200,
					headers: { "X-Request-Id": "req-9" },
				})
			)
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(200);
		expect(error.message).toBe("Rejected");
		expect(error.data).toEqual(body);
		expect(error.code).toBe("NOPE");
		expect(error.kind).toBe("http");
		expect(error.requestId).toBe("req-9");
		expect(error.retryable).toBe(false);
		expect(error.authExpired).toBe(false);
	});

	it("captures X-Request-Id, Retry-After and backend code on HTTP errors", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				mockResponse(
					{ error: "Rate limited", code: "RATE_LIMIT" },
					{
						status: 429,
						headers: {
							"X-Request-Id": "req-42",
							"Retry-After": "2",
						},
					}
				)
			)
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(429);
		expect(error.code).toBe("RATE_LIMIT");
		expect(error.requestId).toBe("req-42");
		expect(error.retryAfterMs).toBe(2000);
		expect(error.retryable).toBe(true);
	});

	it("parses an HTTP-date Retry-After header", async () => {
		const future = new Date(Date.now() + 3000).toUTCString();
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				mockResponse(
					{ error: "Service unavailable" },
					{
						status: 503,
						headers: { "Retry-After": future },
					}
				)
			)
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error.retryAfterMs).toBeGreaterThanOrEqual(0);
		expect(error.retryAfterMs).toBeLessThan(10000);
		expect(error.retryable).toBe(true);
	});

	it.each([
		[{ apiKey: "raw-secret", debug: "internal trace" }],
		[{ success: false, token: "sensitive-token" }],
		[{ error: { apiKey: "nested-secret", hint: "internal hint" } }],
	])(
		"ignores unknown object fields when extracting a message from %j",
		async (body) => {
			vi.stubGlobal(
				"fetch",
				vi.fn().mockResolvedValue(mockResponse(body, { status: 400 }))
			);

			const error = await request("/api/test").catch((err) => err);

			expect(error).toBeInstanceOf(ApiError);
			expect(error.status).toBe(400);
			expect(error.message).toBe("Request failed with status 400");
			expect(error.message).not.toContain("secret");
			expect(error.message).not.toContain("internal");
		}
	);

	it("ignores HTML embedded in a known message field", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				mockResponse(
					{ message: "<html><body>502 Bad Gateway</body></html>" },
					{ status: 502 }
				)
			)
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.message).toBe("Request failed with status 502");
		expect(error.message).not.toContain("<html");
	});

	it("never uses raw HTML as the user message", async () => {
		const html =
			"<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><h1>502 Bad Gateway</h1></body></html>";
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(mockResponse(html, { status: 502 }))
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(502);
		expect(error.message).toBe("Request failed with status 502");
		expect(error.message).not.toContain("<html");
		expect(error.data).toBe(html);
		expect(error.retryable).toBe(true);
	});

	it("uses safe non-HTML text bodies as the message", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(mockResponse("Service overloaded", { status: 503 }))
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error.message).toBe("Service overloaded");
		expect(error.data).toBe("Service overloaded");
	});

	it("accepts 201 responses and 204 empty responses", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				mockResponse({ message: "Created" }, { status: 201 })
			)
			.mockResolvedValueOnce(mockResponse(undefined, { status: 204 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(request("/api/create")).resolves.toEqual({
			message: "Created",
		});
		await expect(request("/api/delete")).resolves.toBeNull();
		expect(fetchMock.mock.calls[1][1].method).toBeUndefined();
	});

	it("returns malformed 2xx text bodies without crashing", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(mockResponse("not-json", { status: 200 }))
		);

		await expect(request("/api/raw")).resolves.toBe("not-json");
	});

	it("classifies network rejection as a retryable ApiError", async () => {
		const cause = new TypeError("Failed to fetch");
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(cause));

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBeNull();
		expect(error.kind).toBe("network");
		expect(error.code).toBe("NETWORK_ERROR");
		expect(error.retryable).toBe(true);
		expect(error.cause).toBe(cause);
	});

	it("classifies timeout aborts as ApiError timeout", async () => {
		const fetchMock = vi.fn((url, init) => {
			return new Promise((resolve, reject) => {
				init.signal.addEventListener("abort", () => {
					const error = new Error("Aborted");
					error.name = "AbortError";
					reject(error);
				});
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		const error = await request("/api/slow", {}, { timeoutMs: 5 }).catch(
			(err) => err
		);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.kind).toBe("timeout");
		expect(error.code).toBe("TIMEOUT");
		expect(error.status).toBeNull();
		expect(error.retryable).toBe(true);
	});

	it("classifies TimeoutError rejections as timeout", async () => {
		const timeout = new Error("Timed out");
		timeout.name = "TimeoutError";
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));

		const error = await request("/api/slow").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.kind).toBe("timeout");
	});

	it("rethrows caller AbortError untouched even with a timeout configured", async () => {
		const controller = new AbortController();
		const expected = abortError();
		const fetchMock = vi.fn((url, init) => {
			return new Promise((resolve, reject) => {
				init.signal.addEventListener("abort", () => {
					reject(expected);
				});
				controller.abort();
			});
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(
			request("/api/test", { signal: controller.signal }, { timeoutMs: 1000 })
		).rejects.toBe(expected);
	});

	it("rethrows fetch AbortError untouched", async () => {
		const expected = abortError();
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(expected));

		await expect(request("/api/test")).rejects.toBe(expected);
	});

	it("propagates response body-read errors instead of swallowing them", async () => {
		const readError = new Error("socket closed");
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				text: vi.fn().mockRejectedValue(readError),
			})
		);

		await expect(request("/api/test")).rejects.toBe(readError);
	});

	it("rethrows AbortError thrown while reading the body", async () => {
		const expected = abortError();
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				status: 200,
				text: vi.fn().mockRejectedValue(expected),
			})
		);

		await expect(request("/api/test")).rejects.toBe(expected);
	});

	it("does not retry mutations on retryable statuses", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			mockResponse({ error: "Upstream unavailable" }, { status: 503 })
		);
		vi.stubGlobal("fetch", fetchMock);

		const error = await request(
			"/api/models/add",
			{ method: "POST", body: JSON.stringify({ model_name: "m" }) }
		).catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(503);
		expect(error.retryable).toBe(true);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it.each([
		[400, false],
		[403, false],
		[404, false],
		[409, false],
		[413, false],
		[502, true],
		[503, true],
	])("classifies status %s retryable=%s", async (status, retryable) => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue(
				mockResponse({ error: `status ${status}` }, { status })
			)
		);

		const error = await request("/api/test").catch((err) => err);

		expect(error).toBeInstanceOf(ApiError);
		expect(error.status).toBe(status);
		expect(error.kind).toBe("http");
		expect(error.retryable).toBe(retryable);
	});
});
