import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { env } from "cloudflare:workers";
import { Elysia } from "elysia";
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker";
import { parseOrigins } from "./auth";
import { authentication } from "./auth/plugin";
import { health } from "./modules/health";

const allowedOrigins = parseOrigins(env.CORS_ORIGINS);

export const app = new Elysia({ adapter: CloudflareAdapter, prefix: "/api" })
  .use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  )
  .use(openapi())
  .use(authentication)
  .use(health)
  .get("/me", ({ user }) => user, { auth: true });

export type App = typeof app;
