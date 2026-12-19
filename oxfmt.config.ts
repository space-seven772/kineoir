import { defineConfig } from "oxfmt";

export default defineConfig({
  printWidth: 80,
  ignorePatterns: [
    "**/dist/**",
    ".agents/**",
    "**/worker-configuration.d.ts",
    "bun.lock",
    "skills-lock.json",
  ],
});
