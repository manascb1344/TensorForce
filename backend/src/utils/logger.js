const LEVELS = {
	debug: 10,
	info: 20,
	warn: 30,
	error: 40,
};

const SENSITIVE_KEYS = new Set([
	"apikey",
	"apisecretkey",
	"api_key",
	"api_secret_key",
	"secret",
	"password",
	"token",
	"authorization",
	"cookie",
	"set-cookie",
	"apca-api-key-id",
	"apca-api-secret-key",
	"mongodb_uri",
	"mongouri",
]);

const ANSI_PATTERN = new RegExp(
	`${String.fromCharCode(27)}\\[[0-?]*[ -/]*[@-~]`,
	"g"
);
const DEFAULT_MAX_DEPTH = 8;
const DEFAULT_MAX_STRING_LENGTH = 2048;

const normalizeLevel = (level) => String(level || "info").toLowerCase();

const sanitizeString = (value, maxStringLength = DEFAULT_MAX_STRING_LENGTH) => {
	let str = String(value)
		.replace(ANSI_PATTERN, "")
		.replace(/[\r\n]+/g, " ");
	if (str.length > maxStringLength) {
		str = `${str.slice(0, maxStringLength)}...[truncated]`;
	}
	return str;
};

const serializeError = (error, maxStringLength = DEFAULT_MAX_STRING_LENGTH) => {
	const serialized = {
		name: sanitizeString(error?.name || "Error", maxStringLength),
		message: sanitizeString(error?.message || "", maxStringLength),
	};
	if (error?.code !== undefined) {
		const code = error.code;
		serialized.code =
			typeof code === "object"
				? "[Object]"
				: sanitizeString(String(code), maxStringLength);
	}
	return serialized;
};

const isSensitiveKey = (key) => SENSITIVE_KEYS.has(String(key).toLowerCase());

export function redact(value, options = {}) {
	const {
		maxDepth = DEFAULT_MAX_DEPTH,
		maxStringLength = DEFAULT_MAX_STRING_LENGTH,
	} = options;
	const seen = new WeakSet();

	const walk = (val, depth, sensitive = false) => {
		if (sensitive) return "[REDACTED]";
		if (val === null || val === undefined) return val;

		const type = typeof val;
		if (type === "string") return sanitizeString(val, maxStringLength);
		if (type === "number" || type === "boolean") return val;
		if (type === "bigint" || type === "symbol" || type === "function") {
			return sanitizeString(String(val), maxStringLength);
		}
		if (val instanceof Error) return serializeError(val, maxStringLength);
		if (val instanceof Date) {
			return Number.isNaN(val.getTime()) ? "Invalid Date" : val.toISOString();
		}
		if (typeof Buffer !== "undefined" && Buffer.isBuffer(val)) {
			return `[Buffer ${val.length}]`;
		}

		if (depth >= maxDepth) return "[MaxDepth]";
		if (seen.has(val)) return "[Circular]";
		seen.add(val);
		try {
			if (Array.isArray(val)) {
				return val.map((item) => walk(item, depth + 1));
			}
			if (val instanceof Map) {
				const out = {};
				for (const [key, item] of val.entries()) {
					out[sanitizeString(String(key), maxStringLength)] = walk(
						item,
						depth + 1,
						isSensitiveKey(key)
					);
				}
				return out;
			}
			if (val instanceof Set) {
				return [...val].map((item) => walk(item, depth + 1));
			}

			const out = {};
			for (const [key, item] of Object.entries(val)) {
				out[sanitizeString(key, maxStringLength)] = walk(
					item,
					depth + 1,
					isSensitiveKey(key)
				);
			}
			return out;
		} catch {
			return "[Unserializable]";
		} finally {
			seen.delete(val);
		}
	};

	return walk(value, 0);
}

export function createLogger({
	level = "info",
	stream = process.stdout,
	service,
	version,
	maxDepth = DEFAULT_MAX_DEPTH,
	maxStringLength = DEFAULT_MAX_STRING_LENGTH,
} = {}) {
	const levelName = normalizeLevel(level);
	const minPriority = LEVELS[levelName] ?? LEVELS.info;
	const redactOptions = { maxDepth, maxStringLength };

	const write = (entry) => {
		let line;
		try {
			line = `${JSON.stringify(entry)}\n`;
		} catch {
			line = `${JSON.stringify({
				time: new Date().toISOString(),
				level: entry.level || "info",
				msg: "log serialization failed",
			})}\n`;
		}
		try {
			if (typeof stream === "function") {
				stream(line);
			} else if (stream && typeof stream.write === "function") {
				stream.write(line);
			}
		} catch {
			// Logging must never crash the application.
		}
	};

	const build = (bindings) => {
		const emit = (lvl, msg, meta) => {
			const name = normalizeLevel(lvl);
			const priority = LEVELS[name];
			if (priority === undefined || priority < minPriority) return;

			let message = msg;
			let extra = meta;
			if (msg instanceof Error) {
				const merged =
					meta && typeof meta === "object" && !(meta instanceof Error)
						? { ...meta, error: redact(msg, redactOptions) }
						: { error: redact(msg, redactOptions) };
				extra = merged;
				message = msg.message;
			}

			const entry = {
				time: new Date().toISOString(),
				level: name,
				msg: sanitizeString(message ?? "", maxStringLength),
				...bindings,
			};

			if (extra !== undefined) {
				const redacted = redact(extra, redactOptions);
				if (
					redacted &&
					typeof redacted === "object" &&
					!Array.isArray(redacted)
				) {
					for (const [key, val] of Object.entries(redacted)) {
						if (key === "time" || key === "level" || key === "msg") continue;
						entry[key] = val;
					}
				} else {
					entry.meta = redacted;
				}
			}

			write(entry);
		};

		const logger = {
			level: levelName,
			isLevelEnabled(lvl) {
				const priority = LEVELS[normalizeLevel(lvl)];
				return priority !== undefined && priority >= minPriority;
			},
			child(childBindings = {}) {
				const safeBindings =
					childBindings && typeof childBindings === "object"
						? redact(childBindings, redactOptions)
						: {};
				return build({ ...bindings, ...safeBindings });
			},
			log(lvl, msg, meta) {
				emit(lvl, msg, meta);
			},
			debug(msg, meta) {
				emit("debug", msg, meta);
			},
			info(msg, meta) {
				emit("info", msg, meta);
			},
			warn(msg, meta) {
				emit("warn", msg, meta);
			},
			error(msg, meta) {
				emit("error", msg, meta);
			},
		};

		return logger;
	};

	const initialBindings = {};
	if (service !== undefined) initialBindings.service = sanitizeString(service, maxStringLength);
	if (version !== undefined) initialBindings.version = sanitizeString(version, maxStringLength);

	return build(initialBindings);
}
