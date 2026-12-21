import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { env } from "cloudflare:workers";
import { Elysia } from "elysia";
import { CloudflareAdapter } from "elysia/adapter/cloudflare-worker";
import { parseOrigins } from "./auth";
import { auth, authHandler } from "./auth/mount";
import { catalog } from "./modules/catalog";
import { config, configAdmin } from "./modules/config";
import { contents } from "./modules/contents";
import { comments } from "./modules/comments";
import { health } from "./modules/health";
import { interactions } from "./modules/interactions";
import { membership } from "./modules/membership";
import { membershipAdmin } from "./modules/membership/admin";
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
  .use(authHandler)
  .use(auth)
  .use(health)
  .use(config)
  .use(configAdmin)
  .use(storage)
  .use(contents)
  .use(tags)
  .use(catalog)
  .use(comments)
  .use(interactions)
  .use(membership)
  .use(membershipAdmin)
  .get("/me", ({ user }) => user, { auth: true });

export type App = typeof app;
