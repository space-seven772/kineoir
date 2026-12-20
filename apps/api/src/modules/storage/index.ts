import { env } from "cloudflare:workers";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { normalizePrefix, serveObject } from "../../lib/media";

const keyQuery = t.Object({ key: t.String({ minLength: 1 }) });

// Admin-only browser over the MEDIA bucket. Content rows reference keys picked here.
export const storage = new Elysia({
  name: "module.storage",
  prefix: "/admin/storage",
})
  .use(auth)
  .guard({ admin: true })
  .get(
    "/",
    async ({ query }) => {
      const prefix = normalizePrefix(query.prefix);
      const page = await env.MEDIA.list({
        prefix,
        delimiter: "/",
        cursor: query.cursor || undefined,
        limit: query.limit ?? 200,
        include: ["httpMetadata"],
      });
      return {
        prefix,
        folders: page.delimitedPrefixes,
        objects: page.objects.map((object) => ({
          key: object.key,
          size: object.size,
          uploaded: object.uploaded.toISOString(),
          contentType: object.httpMetadata?.contentType ?? null,
        })),
        cursor: page.truncated ? page.cursor : null,
      };
    },
    {
      query: t.Object({
        prefix: t.Optional(t.String()),
        cursor: t.Optional(t.String()),
        limit: t.Optional(t.Numeric({ minimum: 1, maximum: 1000 })),
      }),
    },
  )
  // Streams an object for previews; supports Range so <video> can seek.
  .get(
    "/file",
    async ({ query: { key }, request, status }) =>
      (await serveObject(env.MEDIA, key, request, "private, max-age=300")) ??
      status(404, "Not Found"),
    { query: keyQuery },
  )
  .put(
    "/file",
    async ({ query: { key }, request, status }) => {
      if (key.endsWith("/")) return status(400, "Key must not end with /");
      if (!request.body) return status(400, "Empty body");
      const object = await env.MEDIA.put(key, request.body, {
        httpMetadata: {
          contentType:
            request.headers.get("content-type") ?? "application/octet-stream",
        },
      });
      return { key: object.key, size: object.size };
    },
    { query: keyQuery, parse: "none" },
  )
  .delete(
    "/file",
    async ({ query: { key } }) => {
      await env.MEDIA.delete(key);
      return { key };
    },
    { query: keyQuery },
  );
