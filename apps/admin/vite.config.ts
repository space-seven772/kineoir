import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [
    // Must come before the React plugin
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    cloudflare({
      viteEnvironment: { name: "worker" },
      // In dev, let `server.proxy` handle /api instead of routing it through the www Worker
      config: (worker) => {
        if (command === "serve" && worker.assets)
          worker.assets.run_worker_first = false;
      },
    }),
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    // 5173 is taken by apps/www
    port: 5174,
    // Locally, forward API calls to `wrangler dev` in apps/api. In production the admin Worker
    // forwards them through the API service binding instead (see wrangler.jsonc).
    proxy: { "/api": "http://localhost:8787" },
  },
  environments: {
    worker: { build: { sourcemap: true } },
  },
}));
