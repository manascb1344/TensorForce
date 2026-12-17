import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
	plugins: [react()],
	// Load the shared repo-root .env
	envDir: "..",
	server: { port: 5173 },
	test: {
		environment: "jsdom",
		globals: true,
		css: false,
	},
});
