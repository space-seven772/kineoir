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
  lib/          Shared helpers (R2 listing, media kinds, interactions)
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
| `POST /api/admin/contents/:id/stats/recount`           | Recompute the interaction counters from source rows (repair tool)           |
| `GET /api/admin/comments`                              | Moderation list (`contentId`, `type`, `status`, `q`, `userId`, `page`, `pageSize`) |
| `PATCH /api/admin/comments/:id`                        | Hide / restore (`{ status: "visible" \| "hidden" }`)                         |
| `DELETE /api/admin/comments/:id`                       | Hard delete (a top-level comment takes its replies with it)                  |

Admin list and detail responses include `stats` (`likeCount`, `favoriteCount`, `commentCount`, `shareCount`; detail adds a per-channel `shares` breakdown).

## Public catalogue

Read-only routes used by `apps/www`; no session required and only `published` content is visible (anything else is 404).

| Route                                   | Description                                                                                  |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `GET /api/contents`                     | List (`type`, `q`, `page`, `pageSize`) with tags, `itemCount` and `stats`, newest first      |
| `GET /api/contents/:id`                 | Detail with items (`id`, `title`, `sort`)                                                    |
| `GET /api/contents/:id/items/:itemId`   | One item with its `sourceKey`; comics also get `pages` (natural-sorted image keys)           |
| `GET /api/media?key=`                   | Stream (with `Range` support) a published cover, item file or comic page                     |

## Client config

Admin-editable public settings for `apps/www`, stored as key/value rows in `app_setting` (unset keys read as `null`; keys are defined in `src/lib/settings.ts`).

| Route                       | Description                                                                |
| --------------------------- | -------------------------------------------------------------------------- |
| `GET /api/config`           | Public: `{ supportChatUrl }` (customer-service iframe; `null` hides the button) |
| `GET/PUT /api/admin/config` | Admin: read / replace the config                                           |

## Interactions

Every content type supports likes (点赞), favorites (收藏), shares (转发) and comments (评论). Writes are only accepted on `published` content; removing a like/favorite still works after unpublishing.

| Route                                        | Auth          | Description                                                                 |
| -------------------------------------------- | ------------- | --------------------------------------------------------------------------- |
| `GET /api/contents/:id/interactions`         | optional      | Counters, plus `liked` / `favorited` for the signed-in viewer               |
| `PUT/DELETE /api/contents/:id/like`          | session       | Like / unlike (idempotent; returns the new state and counters)              |
| `PUT/DELETE /api/contents/:id/favorite`      | session       | Favorite / unfavorite (idempotent)                                          |
| `POST /api/contents/:id/shares`              | session       | Record a share (`{ channel?: link\|wechat\|weibo\|qq\|other }`)            |
| `GET /api/contents/:id/comments`             | optional      | Top-level comments, newest first (`itemId`, `cursor`, `limit`) with a 3-reply preview |
| `GET /api/comments/:id/replies`              | optional      | Replies, oldest first (`cursor`, `limit`)                                   |
| `POST /api/contents/:id/comments`            | registered    | Comment or reply (`{ body, parentId?, itemId? }`); anonymous users get 403  |
| `DELETE /api/comments/:id`                   | author        | Soft delete (shown as a placeholder while it still has replies)             |
| `GET /api/me/favorites`                      | session       | The viewer's favorites (`type`, `cursor`, `limit`)                          |

Threads are two levels deep: replying to a reply attaches to its top-level comment and records `replyTo`. Lists use keyset cursors (`nextCursor`), so concurrent inserts never shift pages. When an anonymous user signs up, their likes/favorites/shares move to the new account.

Concurrency: likes/favorites use a composite primary key with `INSERT … SELECT … WHERE published ON CONFLICT DO NOTHING`, so double clicks and parallel requests stay idempotent. Counters in `content_stats` are maintained by SQLite triggers (`drizzle/0006_interaction_triggers.sql`) inside the same D1 transaction as the write, so they never drift — including on cascades such as a user deletion. drizzle-kit does not track triggers: if a future migration recreates one of these tables, re-create its triggers in that migration (or run the recount endpoint). Anti-spam uses the [Workers Rate Limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) bindings `INTERACTION_LIMITER` (60/min per user) and `COMMENT_LIMITER` (10/min per user); limits are per-location, so treat them as abuse protection rather than exact quotas.

Remember `bun run db:migrate:remote` before deploying.

Locally `wrangler dev` simulates the bucket; seed it from the admin's 资源存储 page or with `wrangler r2 object put kineoir-media/<key> --file <path> --local`.

`zod` is a direct dependency only so `tsconfig.types.json` can emit the admin plugin's types (TS2883).

Before deploying, create the database with `wrangler d1 create kineoir`, put its id in `wrangler.jsonc`, create the media bucket with `wrangler r2 bucket create kineoir-media`, and set the secret with `wrangler secret put BETTER_AUTH_SECRET`.
