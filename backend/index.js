import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

// Load the repo-root .env before any module reads process.env.
const rootEnvPath = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../.env"
);
loadEnv({ path: rootEnvPath });

const { getConfig } = await import("./config.js");
const { connectDatabases } = await import("./db.js");
const { createApp } = await import("./app.js");

const config = getConfig();
const { UserDetails, ModelDetails, close } = connectDatabases(config);
const app = createApp({ config, UserDetails, ModelDetails });

const server = app.listen(config.port, () => {
	console.log(`App is Running on http://localhost:${config.port}`);
});

const shutdown = (signal) => {
	console.log(`${signal} received; shutting down`);
	server.close(async () => {
		await close();
		process.exit(0);
	});
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

export { app };
