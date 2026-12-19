import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

// Load the repo-root .env before any module reads process.env.
const rootEnvPath = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../.env"
);
loadEnv({ path: rootEnvPath });

const { getConfig, validateConfig } = await import("./config.js");
const { connectDatabases } = await import("./db.js");
const { createApp } = await import("./app.js");
const { configureHttpAgents, pooledFetch } = await import("./http.js");
const { startUpstreamWarmup } = await import("./upstreamWarmup.js");
configureHttpAgents();
const { createLogger } = await import("./src/utils/logger.js");
const { createMetrics } = await import("./src/utils/metrics.js");
const { createShutdown } = await import("./src/utils/shutdown.js");

const config = getConfig();
validateConfig(config);
const logger = createLogger({
	level: config.logLevel,
	service: "tensorforce-backend",
});
const metrics = createMetrics();
const { UserDetails, ModelDetails, close } = connectDatabases(config);
const app = createApp({
	config,
	UserDetails,
	ModelDetails,
	logger,
	metrics,
	fetchImpl: pooledFetch,
});

const server = app.listen(config.port, () => {
	logger.info(`App is Running on http://localhost:${config.port}`, {
		port: config.port,
	});
});

startUpstreamWarmup({ config, fetchImpl: pooledFetch, logger });

server.on("error", (error) => {
	logger.error("Server error", { error });
});

const shutdown = createShutdown({
	server,
	close,
	timeoutMs: config.shutdownTimeoutMs,
	exit: (code) => process.exit(code),
	logger,
});

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("unhandledRejection", (reason) => {
	logger.error("Unhandled rejection", { error: reason });
	shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (error) => {
	logger.error("Uncaught exception", { error });
	shutdown("uncaughtException", 1);
});

export { app };
