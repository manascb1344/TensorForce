import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { getConfig } from "../config.js";
import { parseEncryptionKey } from "../crypto.js";
import { connectDatabases } from "../db.js";
import { migrateKeys } from "../migration.js";
import { createLogger } from "../src/utils/logger.js";

const USAGE = `Usage: node scripts/migrate-keys.js [--dry-run] [--apply]

Encrypts legacy plaintext Alpaca keys in both databases and replaces buyer
secrets with key fingerprints. Dry-run is the default; pass --apply to write.
Requires API_KEY_ENCRYPTION_KEY (32-byte base64 or 64-hex) in the repo-root .env.
Before running --apply, back up both databases, confirm the ML buyer-key
consumer uses the backend resolver (ML_SERVICE_TOKEN) or is disabled, and
plan to set ALLOW_LEGACY_PLAINTEXT_KEYS=false after migration (issue #98).`;

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
	console.log(USAGE);
	process.exit(0);
}
const allowedFlags = new Set(["--apply", "--dry-run"]);
const unknownArgs = args.filter((arg) => !allowedFlags.has(arg));
if (unknownArgs.length > 0) {
	console.error(`Unknown arguments: ${unknownArgs.join(" ")}`);
	process.exit(1);
}
const apply = args.includes("--apply");
if (apply && args.includes("--dry-run")) {
	console.error("Choose either --dry-run or --apply, not both.");
	process.exit(1);
}

const rootEnvPath = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../../.env"
);
loadEnv({ path: rootEnvPath });

const config = getConfig();
let key;
try {
	if (!config.apiKeyEncryptionKey) {
		throw new Error("missing key");
	}
	key = parseEncryptionKey(config.apiKeyEncryptionKey);
} catch {
	console.error(
		"API_KEY_ENCRYPTION_KEY is missing or invalid (expected 32-byte base64 or 64-hex)."
	);
	process.exit(1);
}

if (apply) {
	console.warn(
		"Apply mode enabled. Confirm both databases are backed up, the ML buyer consumer uses the backend resolver (ML_SERVICE_TOKEN) or is disabled, and ALLOW_LEGACY_PLAINTEXT_KEYS is set to false after verification (issue #98)."
	);
}

const logger = createLogger({
	level: config.logLevel,
	service: "tensorforce-migrate-keys",
});
const { UserDetails, ModelDetails, close } = connectDatabases(config);
if (!UserDetails && !ModelDetails) {
	console.error(
		"No databases configured (MONGODB_URI / MONGODB_MODELS_URI); nothing to migrate."
	);
	await close();
	process.exit(1);
}

try {
	const summary = await migrateKeys({
		UserDetails,
		ModelDetails,
		key,
		keyId: config.keyId,
		apply,
		logger,
	});
	console.log(JSON.stringify(summary));
} catch (error) {
	console.error(
		"Key migration failed:",
		error?.message || "unknown error"
	);
	process.exitCode = 1;
} finally {
	await close();
}
