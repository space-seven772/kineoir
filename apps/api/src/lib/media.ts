import type { ContentType } from "../db/schema";

const extensions = {
  video: ["mp4", "m4v", "webm", "mov", "mkv", "m3u8"],
  image: ["jpg", "jpeg", "png", "webp", "gif", "avif"],
  text: ["txt", "md", "html", "htm"],
} as const;

export type MediaKind = keyof typeof extensions;

export function extensionOf(key: string) {
  const name = key.slice(key.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export function isKind(key: string, kind: MediaKind) {
  return (extensions[kind] as readonly string[]).includes(extensionOf(key));
}

// The file kind an episode/chapter of each content type points at. Comic chapters point at a folder of images.
export const itemSourceKind: Record<ContentType, MediaKind> = {
  video: "video",
  drama: "video",
  novel: "text",
  comic: "image",
};

// "第2集" sorts before "第10集".
export const naturalCompare = (a: string, b: string) =>
  a.localeCompare(b, "zh-CN", { numeric: true, sensitivity: "base" });

// Last path segment without extension (files) or trailing slash (folders).
export function displayName(key: string) {
  const isFolder = key.endsWith("/");
  const trimmed = isFolder ? key.slice(0, -1) : key;
  const name = trimmed.slice(trimmed.lastIndexOf("/") + 1);
  if (isFolder) return name;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) : name;
}

export function normalizePrefix(prefix: string | undefined) {
  const value = (prefix ?? "").replace(/^\/+/, "");
  return value && !value.endsWith("/") ? `${value}/` : value;
}

// Lists every object/folder directly under `prefix`, following R2's pagination.
export async function listAll(bucket: R2Bucket, prefix: string) {
  const objects: R2Object[] = [];
  const folders: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, delimiter: "/", cursor });
    objects.push(...page.objects);
    folders.push(...page.delimitedPrefixes);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return { objects, folders };
}

// Byte range actually served, for the 206 `Content-Range` header.
function rangeOf(range: R2Range, size: number) {
  // Local R2 (miniflare) returns `{ offset, length, suffix: undefined }`, so `"suffix" in range` is unreliable.
  const { offset, length, suffix } = range as {
    offset?: number;
    length?: number;
    suffix?: number;
  };
  if (suffix !== undefined) {
    const start = Math.max(size - suffix, 0);
    return { start, end: size - 1 };
  }
  const start = offset ?? 0;
  const end =
    length === undefined ? size - 1 : Math.min(start + length, size) - 1;
  return { start, end };
}

/** Streams an R2 object with conditional and `Range` support (so `<video>` can seek); `null` if missing. */
export async function serveObject(
  bucket: R2Bucket,
  key: string,
  request: Request,
  cacheControl: string,
) {
  const object = await bucket.get(key, {
    range: request.headers,
    onlyIf: request.headers,
  });
  if (!object) return null;

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", cacheControl);

  if (!("body" in object)) return new Response(null, { status: 304, headers });

  if (object.range && request.headers.has("range")) {
    const { start, end } = rangeOf(object.range, object.size);
    headers.set("content-range", `bytes ${start}-${end}/${object.size}`);
    headers.set("content-length", String(end - start + 1));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("content-length", String(object.size));
  return new Response(object.body, { headers });
}
