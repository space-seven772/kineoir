import { expect, mock, test } from "bun:test";
import { join } from "node:path";
import { createD1, createR2 } from "./fakes";

const d1 = createD1(join(import.meta.dir, "../drizzle"));
const media = createR2();

await mock.module("cloudflare:workers", () => ({
  env: {
    CORS_ORIGINS: "",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
    DB: d1.binding,
    MEDIA: media,
  },
}));

const { app } = await import("../src/app");

function request(
  path: string,
  { cookie, headers: initHeaders, ...init }: Omit<RequestInit, "headers"> & { cookie?: string; headers?: Record<string, string> } = {},
) {
  const headers = new Headers(initHeaders);
  if (typeof init.body === "string" && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", cookie);
  return app.handle(new Request(`http://localhost/api${path}`, { ...init, headers }));
}

async function signUp(email: string, role?: string) {
  const response = await request("/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ email, password: "password1234", name: email }),
  });
  expect(response.status).toBe(200);
  if (role) d1.sqlite.query("UPDATE user SET role = ? WHERE email = ?").run(role, email);
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}

// Loosely typed response body for assertions.
// oxlint-disable-next-line no-explicit-any
const read = async (response: Promise<Response>): Promise<any> => (await response).json();

const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

test("GET /api/health returns ok", async () => {
  const response = await request("/health");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("Better Auth is served under the /api prefix", async () => {
  const response = await request("/auth/ok");
  expect(response.status).toBe(200);
});

test("admin routes require an admin session", async () => {
  expect((await request("/admin/contents")).status).toBe(401);
  const cookie = await signUp("user@example.com");
  expect((await request("/admin/contents", { cookie })).status).toBe(403);
  expect((await request("/admin/storage", { cookie })).status).toBe(403);
});

test("content CRUD and importing episodes/chapters from R2", async () => {
  const cookie = await signUp("admin@example.com", "admin");
  for (const key of ["dramas/a/第10集.mp4", "dramas/a/第2集.mp4", "dramas/a/cover.jpg", "dramas/a/第1集.mp4"])
    await media.put(key, "x");
  for (const key of ["comics/b/002/1.jpg", "comics/b/001/1.jpg", "comics/b/001/2.jpg"]) await media.put(key, "x");

  const drama = await read(request("/admin/contents", { ...json({ type: "drama", title: "短剧A", tags: ["甜宠"] }), cookie }));
  expect(drama).toMatchObject({ type: "drama", title: "短剧A", status: "draft", tags: ["甜宠"] });

  const imported = await request(`/admin/contents/${drama.id}/items/import`, { ...json({ prefix: "dramas/a" }), cookie });
  expect(await imported.json()).toEqual({ created: 3, skipped: 0 });
  // Re-import skips keys that are already attached.
  const again = await request(`/admin/contents/${drama.id}/items/import`, { ...json({ prefix: "dramas/a/" }), cookie });
  expect(await again.json()).toEqual({ created: 0, skipped: 3 });

  const detail = await read(request(`/admin/contents/${drama.id}`, { cookie }));
  expect(detail.items.map((item: { title: string }) => item.title)).toEqual(["第1集", "第2集", "第10集"]);

  const ids = detail.items.map((item: { id: string }) => item.id).reverse();
  await request(`/admin/contents/${drama.id}/items/order`, { method: "PUT", body: JSON.stringify({ ids }), cookie });
  const reordered = await read(request(`/admin/contents/${drama.id}`, { cookie }));
  expect(reordered.items.map((item: { id: string }) => item.id)).toEqual(ids);

  const comic = await read(request("/admin/contents", { ...json({ type: "comic", title: "漫画B" }), cookie }));
  await request(`/admin/contents/${comic.id}/items/import`, { ...json({ prefix: "comics/b/" }), cookie });
  const comicDetail = await read(request(`/admin/contents/${comic.id}`, { cookie }));
  expect(comicDetail.items.map((item: { sourceKey: string }) => item.sourceKey)).toEqual([
    "comics/b/001/",
    "comics/b/002/",
  ]);

  const list = await read(request("/admin/contents?type=drama", { cookie }));
  expect(list).toMatchObject({ total: 1, items: [{ id: drama.id, itemCount: 3 }] });

  // Omitted optional enums must not fall back to a default (e.g. status "draft").
  const patch = (body: unknown) => request(`/admin/contents/${drama.id}`, { method: "PATCH", body: JSON.stringify(body), cookie });
  await patch({ status: "published" });
  expect(await read(patch({ title: "短剧A2" }))).toMatchObject({ title: "短剧A2", status: "published" });
  expect(await read(request("/admin/contents", { cookie }))).toMatchObject({ total: 2 });
  expect(await read(request("/admin/contents?type=drama&status=published", { cookie }))).toMatchObject({ total: 1 });

  expect((await request(`/admin/contents/${drama.id}`, { method: "DELETE", cookie })).status).toBe(200);
  expect((await request(`/admin/contents/${drama.id}`, { cookie })).status).toBe(404);
  expect(d1.sqlite.query("SELECT count(*) AS n FROM content_item WHERE content_id = ?").get(drama.id)).toEqual({ n: 0 });
});

test("tags are managed per content type and linked by name", async () => {
  const cookie = await signUp("tagger@example.com", "admin");
  type Tag = { id: string; name: string; contentCount: number };
  const listTags = async (type: string): Promise<Tag[]> => read(request(`/admin/tags?type=${type}`, { cookie }));
  const byName = async (type: string, name: string) => (await listTags(type)).find((tag) => tag.name === name);

  // Seeded by migration.
  expect((await listTags("novel")).map((tag) => tag.name)).toContain("玄幻");

  const novel = await read(
    request("/admin/contents", { ...json({ type: "novel", title: "小说C", tags: ["玄幻", " 新标签 ", "玄幻"] }), cookie }),
  );
  expect(novel.tags).toEqual(["玄幻", "新标签"]);
  const created = await byName("novel", "新标签");
  expect(created).toMatchObject({ contentCount: 1 });
  // Same name under another type is a separate tag.
  expect(await byName("comic", "新标签")).toBeUndefined();

  const duplicate = await request("/admin/tags", { ...json({ type: "novel", name: "玄幻" }), cookie });
  expect(duplicate.status).toBe(409);

  const renamed = await request(`/admin/tags/${created!.id}`, { method: "PATCH", body: JSON.stringify({ name: "改名" }), cookie });
  expect(renamed.status).toBe(200);
  expect((await read(request(`/admin/contents/${novel.id}`, { cookie }))).tags).toEqual(["玄幻", "改名"]);

  const xuanhuan = await byName("novel", "玄幻");
  expect((await request(`/admin/tags/${xuanhuan!.id}`, { method: "DELETE", cookie })).status).toBe(200);
  expect((await read(request(`/admin/contents/${novel.id}`, { cookie }))).tags).toEqual(["改名"]);

  const cleared = await read(request(`/admin/contents/${novel.id}`, { method: "PATCH", body: JSON.stringify({ tags: [] }), cookie }));
  expect(cleared.tags).toEqual([]);
});

test("storage lists folders and serves byte ranges", async () => {
  const cookie = await signUp("admin2@example.com", "admin");
  const upload = await request("/admin/storage/file?key=videos/v/01.mp4", {
    method: "PUT",
    body: "0123456789",
    headers: { "content-type": "video/mp4" },
    cookie,
  });
  expect(await upload.json()).toEqual({ key: "videos/v/01.mp4", size: 10 });

  const root = await read(request("/admin/storage?prefix=videos", { cookie }));
  expect(root).toMatchObject({ prefix: "videos/", folders: ["videos/v/"], objects: [] });

  const partial = await request("/admin/storage/file?key=videos/v/01.mp4", { cookie, headers: { range: "bytes=2-5" } });
  expect(partial.status).toBe(206);
  expect(partial.headers.get("content-range")).toBe("bytes 2-5/10");
  expect(await partial.text()).toBe("2345");

  const full = await request("/admin/storage/file?key=videos/v/01.mp4", { cookie });
  expect(full.headers.get("content-type")).toBe("video/mp4");
  expect(await full.text()).toBe("0123456789");
});
