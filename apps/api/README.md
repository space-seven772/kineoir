# @kineoir/api

ElysiaJS + Better Auth + Drizzle (D1) on Cloudflare Workers, following
[Elysia's Cloudflare Worker guide](https://elysiajs.com/integrations/cloudflare-worker).

## Setup

```sh
cp .env.example .env   # set BETTER_AUTH_SECRET
bun run db:migrate:local
bun run dev                      # http://localhost:8787
```

## Scripts

| Script                                   | Description                                                           |
| ---------------------------------------- | --------------------------------------------------------------------- |
| `dev` / `deploy`                         | `wrangler dev` / `wrangler deploy`                                    |
| `cf-typegen`                             | Regenerate `worker-configuration.d.ts` after editing `wrangler.jsonc` |
| `db:generate`                            | Generate a migration from `src/db/schema` into `drizzle/`             |
| `db:migrate:local` / `db:migrate:remote` | Apply D1 migrations                                                   |
| `admin:create`                           | Create or promote an admin user (`--email`, `--remote`)               |

## Layout

```
src/
  index.ts      Worker entry (`app.compile()`)
  app.ts        Elysia app: CORS, OpenAPI, auth, modules
  auth/         Better Auth instance + Elysia plugin (`auth: true` macro)
  db/           Drizzle client and schema
  modules/      Feature modules (one Elysia plugin each)
```

Bindings are read with `import { env } from "cloudflare:workers"`.

All routes are served under the `/api` prefix: `/api/health`, `/api/auth/*` (Better Auth; email/password plus anonymous sign-in via `POST /api/auth/sign-in/anonymous`), `/api/me` (requires session), `/api/openapi`. `apps/www` and `apps/admin` proxy `/api/*` to this Worker through a service binding.

## Admin

The Better Auth [admin plugin](https://better-auth.com/docs/plugins/admin) adds `role`/ban fields and the `/api/auth/admin/*` endpoints. Only users with the `admin` role can sign in to `apps/admin`. New users get `role = 'user'`. Create the first admin (or promote an existing user and reset their password) with:

```sh
bun run admin:create --email you@example.com [--name Admin] [--remote]   # prompts for the password
```

The script writes to D1 through `wrangler d1 execute` (local by default), so the API does not need to be running.

`zod` is a direct dependency only so `tsconfig.types.json` can emit the admin plugin's types (TS2883).

Before deploying, create the database with `wrangler d1 create kineoir`, put its id in `wrangler.jsonc`, and set the secret with `wrangler secret put BETTER_AUTH_SECRET`.
