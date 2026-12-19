import { env } from "cloudflare:workers";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { normalizePrefix } from "../../lib/media";

const keyQuery = t.Object({ key: t.String({ minLength: 1 }) });

// Byte range actually served, for the 206 `Content-Range` header.
function rangeOf(range: R2Range, size: number) {
  if ("suffix" in range) {
    const start = Math.max(size - range.suffix, 0);
    return { start, end: size - 1 };
  }
  const start = range.offset ?? 0;
  const end =
    range.length === undefined
      ? size - 1
      : Math.min(start + range.length, size) - 1;
  return { start, end };
}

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
    async ({ query: { key }, request, status }) => {
      const object = await env.MEDIA.get(key, {
        range: request.headers,
        onlyIf: request.headers,
      });
      if (!object) return status(404, "Not Found");

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("etag", object.httpEtag);
      headers.set("accept-ranges", "bytes");
      headers.set("cache-control", "private, max-age=300");

      if (!("body" in object)) return new Response(null, { status: 304, headers });

      if (object.range && request.headers.has("range")) {
        const { start, end } = rangeOf(object.range, object.size);
        headers.set("content-range", `bytes ${start}-${end}/${object.size}`);
        headers.set("content-length", String(end - start + 1));
        return new Response(object.body, { status: 206, headers });
      }
      headers.set("content-length", String(object.size));
      return new Response(object.body, { headers });
    },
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
