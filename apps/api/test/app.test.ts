import { expect, mock, test } from "bun:test";

await mock.module("cloudflare:workers", () => ({
  env: {
    CORS_ORIGINS: "",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
  },
}));

const { app } = await import("../src/app");

test("GET /api/health returns ok", async () => {
  const response = await app.handle(new Request("http://localhost/api/health"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("Better Auth is served under the /api prefix", async () => {
  const response = await app.handle(
    new Request("http://localhost/api/auth/ok"),
  );
  expect(response.status).toBe(200);
});
