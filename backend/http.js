import http from "node:http";
import https from "node:https";
import { URL } from "node:url";

const DEFAULT_AGENT_OPTIONS = {
	keepAlive: true,
	keepAliveMsecs: 30000,
	timeout: 120000,
	maxSockets: 64,
	maxFreeSockets: 32,
	scheduling: "lifo",
};

export function configureHttpAgents(options = {}) {
	const agentOptions = { ...DEFAULT_AGENT_OPTIONS, ...options };
	http.globalAgent = new http.Agent(agentOptions);
	https.globalAgent = new https.Agent(agentOptions);
}

export function pooledFetch(url, init = {}) {
	return new Promise((resolve, reject) => {
		let parsed;
		try {
			parsed = new URL(url);
		} catch (error) {
			reject(error);
			return;
		}
		const isHttps = parsed.protocol === "https:";
		const transport = isHttps ? https : http;
		const method = String(init.method || "GET").toUpperCase();
		const headers = {};
		Object.entries(init.headers || {}).forEach(([key, value]) => {
			if (value !== undefined && value !== null) headers[key] = String(value);
		});
		const body = init.body;
		if (
			body !== undefined &&
			body !== null &&
			!Object.keys(headers).some(
				(key) => key.toLowerCase() === "content-length"
			)
		) {
			const payload =
				typeof body === "string" || Buffer.isBuffer(body)
					? body
					: String(body);
			headers["Content-Length"] = Buffer.byteLength(payload);
		}

		const signal = init.signal;
		let settled = false;
		let onAbort = null;
		const cleanup = () => {
			if (signal && onAbort) {
				signal.removeEventListener("abort", onAbort);
			}
		};
		const fail = (error) => {
			if (settled) return;
			settled = true;
			cleanup();
			reject(error);
		};

		const request = transport.request(
			{
				protocol: parsed.protocol,
				hostname: parsed.hostname,
				port: parsed.port || (isHttps ? 443 : 80),
				path: `${parsed.pathname}${parsed.search}`,
				method,
				headers,
				agent: transport.globalAgent,
			},
			(response) => {
				const chunks = [];
				response.on("data", (chunk) => chunks.push(chunk));
				response.on("end", () => {
					if (settled) return;
					settled = true;
					cleanup();
					const text = Buffer.concat(chunks).toString("utf8");
					const status = response.statusCode || 0;
					resolve({
						ok: status >= 200 && status < 300,
						status,
						statusText: response.statusMessage || "",
						headers: {
							get(name) {
								const target = String(name).toLowerCase();
								const key = Object.keys(response.headers).find(
									(candidate) =>
										candidate.toLowerCase() === target
								);
								return key ? response.headers[key] : null;
							},
						},
						async text() {
							return text;
						},
						async json() {
							return text ? JSON.parse(text) : null;
						},
					});
				});
				response.on("error", fail);
			}
		);

		onAbort = () => {
			const reason = signal?.reason;
			const error = new Error("Request aborted");
			error.name =
				reason?.name === "TimeoutError" ? "TimeoutError" : "AbortError";
			if (reason && reason.code) error.code = reason.code;
			request.destroy(error);
			fail(error);
		};

		if (signal) {
			if (signal.aborted) {
				onAbort();
				return;
			}
			signal.addEventListener("abort", onAbort, { once: true });
		}

		request.on("error", (error) => {
			if (error?.name === "AbortError" || error?.name === "TimeoutError") {
				fail(error);
				return;
			}
			fail(error);
		});
		request.setTimeout(60000, () => {
			const error = new Error("Upstream request timed out");
			error.name = "TimeoutError";
			request.destroy(error);
			fail(error);
		});

		if (body !== undefined && body !== null) {
			request.write(
				typeof body === "string" || Buffer.isBuffer(body)
					? body
					: String(body)
			);
		}
		request.end();
	});
}
