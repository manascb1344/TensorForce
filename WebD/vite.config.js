import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
	plugins: [react()],
	// Load the shared repo-root .env
	envDir: "..",
	server: { port: 5173 },
	build: {
		modulePreload: false,
		rollupOptions: {
			input: {
				index: fileURLToPath(new URL("./index.html", import.meta.url)),
				app: fileURLToPath(new URL("./app.html", import.meta.url)),
			},
		},
	},
	test: {
		environment: "jsdom",
		globals: true,
		css: false,
	},
});
