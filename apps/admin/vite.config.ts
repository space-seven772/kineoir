import { resolve } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type ProxyOptions } from "vite";

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, import.meta.dirname, ["DEV_", "API_"]);
  const port = Number(env.DEV_PORT || 5104);
  const proxy: Record<string, string | ProxyOptions> = {
    "/api": "http://localhost:8787",
  };

  return {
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
      port,
      strictPort: true,
      proxy,
    },
    environments: {
      worker: { build: { sourcemap: true } },
    },
  };
});
