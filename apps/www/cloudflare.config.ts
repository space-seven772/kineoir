import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "kineoir-www",
		compatibilityDate: "2026-12-19",
		entrypoint: "./src/index.ts",
	},
});
