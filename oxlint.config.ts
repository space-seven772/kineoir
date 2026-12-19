import { defineConfig } from "oxlint";

export default defineConfig({
  plugins: ["typescript", "unicorn", "oxc", "import"],
  categories: {
    correctness: "error",
    suspicious: "warn",
  },
  rules: {
    "no-shadow": "off",
    "import/no-unassigned-import": ["warn", { allow: ["**/*.css"] }],
  },
  env: {
    builtin: true,
  },
  ignorePatterns: [
    "**/dist/**",
    ".agents/**",
    "**/worker-configuration.d.ts",
    "**/routeTree.gen.ts",
  ],
  options: {
    typeAware: true,
  },
});
