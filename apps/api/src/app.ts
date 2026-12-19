import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { env } from "cloudflare:workers";
import { Elysia } from "elysia";
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker";
import { parseOrigins } from "./auth";
import { auth } from "./auth/mount";
import { contents } from "./modules/contents";
import { health } from "./modules/health";
import { storage } from "./modules/storage";
import { tags } from "./modules/tags";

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
  .use(auth)
  .use(health)
  .use(storage)
  .use(contents)
  .use(tags)
  .get("/me", ({ user }) => user, { auth: true });

export type App = typeof app;
