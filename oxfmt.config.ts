import { defineConfig } from "oxfmt";

export default defineConfig({
  printWidth: 80,
  ignorePatterns: [
    "**/dist/**",
    ".agents/**",
    "**/worker-configuration.d.ts",
    "**/routeTree.gen.ts",
    "bun.lock",
    "skills-lock.json",
  ],
});
