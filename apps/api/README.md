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
  lib/          Shared helpers (R2 listing, media kinds)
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

## Content & media

The platform hosts four content types (`video` 视频, `comic` 漫画, `novel` 小说, `drama` 短剧) in the `content` table; each has ordered episodes/chapters in `content_item`. Media files are **not** stored in D1 — rows only hold keys in the `MEDIA` R2 bucket:

| Type              | `content_item.source_key`                     |
| ----------------- | --------------------------------------------- |
| `video` / `drama` | a video file (`.mp4`, `.webm`, `.m3u8`, …)    |
| `novel`           | a text file (`.txt`, `.md`, `.html`)          |
| `comic`           | a folder prefix (`comics/x/001/`) of page images |

`content.cover_key` points at a cover image. Videos are referenced as-is; there is no transcoding or parsing yet.

Admin-only endpoints (`admin: true` macro, requires the `admin` role):

| Route                                                  | Description                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `GET /api/admin/storage?prefix=&cursor=`               | List R2 folders/objects under a prefix                                       |
| `GET/PUT/DELETE /api/admin/storage/file?key=`          | Stream (with `Range` support) / upload / delete an object                    |
| `GET/POST /api/admin/contents`                         | List (`type`, `status`, `q`, `page`, `pageSize`) / create content            |
| `GET/PATCH/DELETE /api/admin/contents/:id`             | Detail with items / update / delete (items too; R2 files are kept)           |
| `POST /api/admin/contents/:id/items`                   | Add an episode/chapter                                                       |
| `POST /api/admin/contents/:id/items/import`            | Create items from every matching file (comics: sub-folder) under an R2 prefix, natural-sorted; already attached keys are skipped |
| `PUT /api/admin/contents/:id/items/order`              | Reorder items (`{ ids }`)                                                    |
| `PATCH/DELETE /api/admin/contents/:id/items/:itemId`   | Update / delete an item                                                      |

Locally `wrangler dev` simulates the bucket; seed it from the admin's 资源存储 page or with `wrangler r2 object put kineoir-media/<key> --file <path> --local`.

`zod` is a direct dependency only so `tsconfig.types.json` can emit the admin plugin's types (TS2883).

Before deploying, create the database with `wrangler d1 create kineoir`, put its id in `wrangler.jsonc`, create the media bucket with `wrangler r2 bucket create kineoir-media`, and set the secret with `wrangler secret put BETTER_AUTH_SECRET`.
