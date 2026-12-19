import { treaty } from "@elysiajs/eden";
import type { App } from "@kineoir/api";

// Same-origin: the www Worker proxies /api/* to the api Worker.
export const api = treaty<App>(window.location.origin, {
  fetch: { credentials: "include" },
}).api;
