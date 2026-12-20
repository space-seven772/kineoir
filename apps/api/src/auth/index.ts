import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins/admin";
import { anonymous } from "better-auth/plugins/anonymous";
import { env } from "cloudflare:workers";
import { db } from "../db";
import * as schema from "../db/schema";
import { transferInteractions } from "../lib/interactions";

export const parseOrigins = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

export const betterAuthInstance = betterAuth({
  basePath: "/api/auth",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: parseOrigins(env.CORS_ORIGINS),
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: { enabled: true },
  plugins: [
    anonymous({
      onLinkAccount: ({ anonymousUser, newUser }) =>
        transferInteractions(anonymousUser.user.id, newUser.user.id),
    }),
    admin(),
  ],
});
