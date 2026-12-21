import { describe, expect, mock, test } from "bun:test";
import { join } from "node:path";
import { createD1, createR2 } from "./fakes";

const d1 = createD1(join(import.meta.dir, "../drizzle"));
const media = createR2();
// Rate limiter stand-in: keys in `denied` are over the limit.
const denied = new Set<string>();
const limiter = { limit: async ({ key }: { key: string }) => ({ success: !denied.has(key) }) };

await mock.module("cloudflare:workers", () => ({
  env: {
    CORS_ORIGINS: "",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret",
    DB: d1.binding,
    MEDIA: media,
    INTERACTION_LIMITER: limiter,
    COMMENT_LIMITER: limiter,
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

test("client config is public and editable by admins", async () => {
  const seeded = await read(request("/config"));
  expect(seeded.supportChatUrl).toStartWith("https://");

  const put = (body: unknown, cookie?: string) =>
    request("/admin/config", { method: "PUT", body: JSON.stringify(body), cookie });
  expect((await put({ supportChatUrl: null }, await signUp("config-user@example.com"))).status).toBe(403);

  const cookie = await signUp("config-admin@example.com", "admin");
  expect((await put({ supportChatUrl: "javascript:alert(1)" }, cookie)).status).toBe(422);
  expect(await read(put({ supportChatUrl: "https://chat.example.com" }, cookie))).toEqual({ supportChatUrl: "https://chat.example.com" });
  expect(await read(request("/config"))).toEqual({ supportChatUrl: "https://chat.example.com" });
  await put({ supportChatUrl: null }, cookie);
  expect(await read(request("/admin/config", { cookie }))).toEqual({ supportChatUrl: null });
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

test("videos are series or movies; a movie holds a single video", async () => {
  const cookie = await signUp("movie-admin@example.com", "admin");
  for (const key of ["movies/m/1.mp4", "movies/m/2.mp4", "movies/m/still.jpg"]) await media.put(key, "x");

  const series = await read(request("/admin/contents", { ...json({ type: "video", title: "剧集" }), cookie }));
  expect(series.format).toBe("series");
  const drama = await read(request("/admin/contents", { ...json({ type: "drama", title: "短剧", format: "movie" }), cookie }));
  expect(drama.format).toBeNull();

  const movie = await read(
    request("/admin/contents", { ...json({ type: "video", title: "电影", format: "movie", status: "published" }), cookie }),
  );
  expect(movie.format).toBe("movie");
  expect(
    await read(request(`/admin/contents/${movie.id}/items/import`, { ...json({ prefix: "movies/m/" }), cookie })),
  ).toEqual({ created: 1, skipped: 1 });
  const extra = await request(`/admin/contents/${movie.id}/items`, {
    ...json({ title: "2", sourceKey: "movies/m/2.mp4" }),
    cookie,
  });
  expect(extra.status).toBe(409);
  expect(await extra.json()).toEqual({ message: expect.any(String) });

  // Episode covers are stored per item and become public with the content.
  const [episode] = (await read(request(`/admin/contents/${movie.id}`, { cookie }))).items;
  await request(`/admin/contents/${movie.id}/items/${episode.id}`, {
    method: "PATCH",
    body: JSON.stringify({ coverKey: "movies/m/still.jpg" }),
    cookie,
  });
  expect(await read(request(`/contents/${movie.id}`))).toMatchObject({
    format: "movie",
    items: [{ id: episode.id, coverKey: "movies/m/still.jpg" }],
  });
  expect((await request(`/media?key=${encodeURIComponent("movies/m/still.jpg")}`)).status).toBe(200);

  // A series with several episodes can't become a movie.
  for (const sourceKey of ["movies/m/1.mp4", "movies/m/2.mp4"])
    await request(`/admin/contents/${series.id}/items`, { ...json({ title: sourceKey, sourceKey }), cookie });
  const patch = await request(`/admin/contents/${series.id}`, {
    method: "PATCH",
    body: JSON.stringify({ format: "movie" }),
    cookie,
  });
  expect(patch.status).toBe(409);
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

test("public catalogue only exposes published content and its media", async () => {
  const cookie = await signUp("p-admin@example.com", "admin");
  for (const key of [
    "pub/cover.jpg",
    "pub/c1/2.jpg",
    "pub/c1/10.jpg",
    "pub/c10/1.jpg",
    "pub/draft.jpg",
  ])
    await media.put(key, "x");
  const comic = await read(
    request("/admin/contents", {
      ...json({
        type: "comic",
        title: "公开漫画",
        coverKey: "pub/cover.jpg",
        status: "published",
      }),
      cookie,
    }),
  );
  const draft = await read(
    request("/admin/contents", {
      ...json({ type: "comic", title: "草稿漫画", coverKey: "pub/draft.jpg" }),
      cookie,
    }),
  );
  const chapter = await read(
    request(`/admin/contents/${comic.id}/items`, {
      ...json({ title: "第1话", sourceKey: "pub/c1" }),
      cookie,
    }),
  );

  const list = await read(request("/contents?type=comic"));
  expect(list.items.map((item: { id: string }) => item.id)).toEqual([comic.id]);
  expect(list.items[0]).toMatchObject({
    itemCount: 1,
    stats: { likeCount: 0 },
  });
  expect((await request(`/contents/${draft.id}`)).status).toBe(404);
  expect(await read(request(`/contents/${comic.id}`))).toMatchObject({
    items: [{ id: chapter.id, title: "第1话" }],
  });
  expect(
    await read(request(`/contents/${comic.id}/items/${chapter.id}`)),
  ).toMatchObject({
    pages: ["pub/c1/2.jpg", "pub/c1/10.jpg"],
  });

  const status = (key: string) =>
    request(`/media?key=${encodeURIComponent(key)}`).then(
      (response) => response.status,
    );
  expect(await status("pub/cover.jpg")).toBe(200);
  expect(await status("pub/c1/10.jpg")).toBe(200);
  // Not a page of the `pub/c1` chapter despite the shared prefix, and drafts stay private.
  expect(await status("pub/c10/1.jpg")).toBe(404);
  expect(await status("pub/draft.jpg")).toBe(404);
});

describe("interactions", () => {
  const send = (method: string, path: string, cookie: string, body?: unknown) =>
    request(path, { method, cookie, body: body === undefined ? undefined : JSON.stringify(body) });

  async function published(admin: string, title: string, status = "published") {
    return read(request("/admin/contents", { ...json({ type: "drama", title, status }), cookie: admin }));
  }

  test("likes and favorites are idempotent under concurrent requests", async () => {
    const admin = await signUp("i-admin@example.com", "admin");
    const alice = await signUp("i-alice@example.com");
    const bob = await signUp("i-bob@example.com");
    const drama = await published(admin, "互动短剧");

    const likes = await Promise.all(Array.from({ length: 5 }, () => send("PUT", `/contents/${drama.id}/like`, alice)));
    expect(likes.every((response) => response.status === 200)).toBe(true);
    expect(await read(send("PUT", `/contents/${drama.id}/like`, bob))).toMatchObject({ likeCount: 2, liked: true });
    await Promise.all([send("DELETE", `/contents/${drama.id}/like`, bob), send("DELETE", `/contents/${drama.id}/like`, bob)]);
    expect(await read(request(`/contents/${drama.id}/interactions`, { cookie: bob }))).toMatchObject({
      likeCount: 1,
      liked: false,
    });

    await send("PUT", `/contents/${drama.id}/favorite`, alice);
    const favorites = await read(request("/me/favorites", { cookie: alice }));
    expect(favorites).toMatchObject({ items: [{ id: drama.id, title: "互动短剧" }], nextCursor: null });
    // Public read without a session.
    expect(await read(request(`/contents/${drama.id}/interactions`))).toMatchObject({
      likeCount: 1,
      favoriteCount: 1,
      liked: false,
    });

    // Unpublished content can't gain interactions, but existing ones can still be removed.
    await send("PATCH", `/admin/contents/${drama.id}`, admin, { status: "archived" });
    expect((await send("PUT", `/contents/${drama.id}/like`, bob)).status).toBe(404);
    expect(await read(send("DELETE", `/contents/${drama.id}/favorite`, alice))).toMatchObject({ favoriteCount: 0 });

    // Deleting a user cascades their likes and the trigger keeps the counter exact.
    d1.sqlite.query("DELETE FROM user WHERE email = ?").run("i-alice@example.com");
    expect((await read(request(`/admin/contents/${drama.id}`, { cookie: admin }))).stats).toMatchObject({ likeCount: 0 });
  });

  test("shares are counted per channel and rate limited", async () => {
    const admin = await signUp("s-admin@example.com", "admin");
    const user = await signUp("s-user@example.com");
    const drama = await published(admin, "分享短剧");
    await send("POST", `/contents/${drama.id}/shares`, user, { channel: "wechat" });
    expect(await read(send("POST", `/contents/${drama.id}/shares`, user, {}))).toMatchObject({ shareCount: 2 });

    const { id: userId } = await read(request("/me", { cookie: user }));
    denied.add(userId);
    const limited = await send("POST", `/contents/${drama.id}/shares`, user, {});
    denied.delete(userId);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ message: "操作太频繁，请稍后再试" });

    const detail = await read(request(`/admin/contents/${drama.id}`, { cookie: admin }));
    expect(detail.stats.shareCount).toBe(2);
    expect(detail.stats.shares).toEqual(
      expect.arrayContaining([
        { channel: "wechat", count: 1 },
        { channel: "link", count: 1 },
      ]),
    );
    const list = await read(request("/admin/contents?type=drama&q=分享", { cookie: admin }));
    expect(list.items[0].stats).toEqual({ likeCount: 0, favoriteCount: 0, commentCount: 0, shareCount: 2 });
  });

  test("comments: threads, author delete, moderation and counters", async () => {
    const admin = await signUp("c-admin@example.com", "admin");
    const alice = await signUp("c-alice@example.com");
    const bob = await signUp("c-bob@example.com");
    const drama = await published(admin, "评论短剧");
    const commentCount = async () =>
      (await read(request(`/contents/${drama.id}/interactions`))).commentCount as number;

    const top = await read(send("POST", `/contents/${drama.id}/comments`, alice, { body: "  好看  " }));
    expect(top).toMatchObject({ body: "好看", parentId: null, mine: true, user: { name: "c-alice@example.com" } });
    const reply = await read(send("POST", `/contents/${drama.id}/comments`, bob, { body: "同意", parentId: top.id }));
    // Replying to a reply is flattened onto the thread and names the replied-to user.
    const nested = await read(send("POST", `/contents/${drama.id}/comments`, alice, { body: "谢谢", parentId: reply.id }));
    expect(nested).toMatchObject({ parentId: top.id, replyTo: { name: "c-bob@example.com" } });
    expect(await commentCount()).toBe(3);

    const listed = await read(request(`/contents/${drama.id}/comments`, { cookie: bob }));
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]).toMatchObject({ id: top.id, replyCount: 2, mine: false });
    expect(listed.items[0].replies.map((r: { body: string }) => r.body)).toEqual(["同意", "谢谢"]);

    const firstPage = await read(request(`/comments/${top.id}/replies?limit=1`));
    expect(firstPage.items.map((r: { id: string }) => r.id)).toEqual([reply.id]);
    const secondPage = await read(request(`/comments/${top.id}/replies?limit=1&cursor=${firstPage.nextCursor}`));
    expect(secondPage).toMatchObject({ items: [{ id: nested.id }], nextCursor: null });

    // Only the author can delete; deleting twice doesn't double count.
    expect((await send("DELETE", `/comments/${top.id}`, bob)).status).toBe(404);
    await Promise.all([send("DELETE", `/comments/${top.id}`, alice), send("DELETE", `/comments/${top.id}`, alice)]);
    expect(await commentCount()).toBe(2);
    const placeholder = (await read(request(`/contents/${drama.id}/comments`))).items[0];
    expect(placeholder).toMatchObject({ id: top.id, status: "deleted", body: null, user: null });
    expect((await send("POST", `/contents/${drama.id}/comments`, bob, { body: "x", parentId: top.id })).status).toBe(404);

    // Admin hide/show adjusts counters once per transition.
    const hide = () => send("PATCH", `/admin/comments/${reply.id}`, admin, { status: "hidden" });
    await Promise.all([hide(), hide()]);
    expect(await commentCount()).toBe(1);
    expect((await read(request(`/contents/${drama.id}/comments`))).items[0].replyCount).toBe(1);
    await send("PATCH", `/admin/comments/${reply.id}`, admin, { status: "visible" });
    expect(await commentCount()).toBe(2);
    expect((await send("PATCH", `/admin/comments/${top.id}`, admin, { status: "visible" })).status).toBe(404);

    const moderation = await read(request(`/admin/comments?contentId=${drama.id}&status=visible`, { cookie: admin }));
    expect(moderation).toMatchObject({ total: 2 });
    expect(moderation.items[0]).toMatchObject({ content: { title: "评论短剧" }, user: { email: "c-alice@example.com" } });

    // Hard delete removes the thread; recount agrees with the trigger-maintained counters.
    expect((await send("DELETE", `/admin/comments/${top.id}`, admin)).status).toBe(200);
    expect(await commentCount()).toBe(0);
    const recounted = await read(send("POST", `/admin/contents/${drama.id}/stats/recount`, admin));
    expect(recounted).toMatchObject({ commentCount: 0 });
  });

  test("comment validation: anonymous users, rate limit, items and drafts", async () => {
    const admin = await signUp("v-admin@example.com", "admin");
    const user = await signUp("v-user@example.com");
    const drama = await published(admin, "校验短剧");
    const draft = await published(admin, "草稿短剧", "draft");
    const item = await read(
      request(`/admin/contents/${drama.id}/items`, { ...json({ title: "第1集", sourceKey: "a.mp4" }), cookie: admin }),
    );

    const anonymous = await request("/auth/sign-in/anonymous", { method: "POST" });
    const guest = anonymous.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
    expect((await send("POST", `/contents/${drama.id}/comments`, guest, { body: "hi" })).status).toBe(403);
    expect((await send("PUT", `/contents/${drama.id}/like`, guest)).status).toBe(200);

    expect((await send("POST", `/contents/${draft.id}/comments`, user, { body: "hi" })).status).toBe(404);
    expect((await send("POST", `/contents/${drama.id}/comments`, user, { body: "   " })).status).toBe(400);
    expect((await send("POST", `/contents/${drama.id}/comments`, user, { body: "hi", itemId: "nope" })).status).toBe(404);
    const onItem = await read(send("POST", `/contents/${drama.id}/comments`, user, { body: "第一集好看", itemId: item.id }));
    expect(onItem.itemId).toBe(item.id);
    expect((await read(request(`/contents/${drama.id}/comments?itemId=${item.id}`))).items).toHaveLength(1);

    // Linking the anonymous account keeps its likes.
    const linked = await request("/auth/sign-up/email", {
      method: "POST",
      cookie: guest,
      body: JSON.stringify({ email: "v-linked@example.com", password: "password1234", name: "linked" }),
    });
    expect(linked.status).toBe(200);
    const account = linked.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
    expect(await read(request(`/contents/${drama.id}/interactions`, { cookie: account }))).toMatchObject({
      likeCount: 1,
      liked: true,
    });

    const { id: userId } = await read(request("/me", { cookie: user }));
    denied.add(userId);
    expect((await send("POST", `/contents/${drama.id}/comments`, user, { body: "spam" })).status).toBe(429);
    denied.delete(userId);
  });
});

describe("membership", () => {
  const send = (method: string, path: string, cookie: string, body?: unknown) =>
    request(path, {
      method,
      cookie,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  test("levels and plans: seeded defaults, rank rules and in-use protection", async () => {
    const admin = await signUp("m-admin@example.com", "admin");
    const levels = await read(request("/membership/levels"));
    expect(levels.map((level: { rank: number }) => level.rank)).toEqual([
      0, 10,
    ]);
    expect(levels[1]).toMatchObject({
      name: "标准会员",
      plans: [{ name: "月卡" }, { name: "季卡" }, { name: "年卡" }],
    });
    expect(levels[1].benefits).toContain("解锁普通 VIP 电影");

    expect(
      (
        await send("POST", "/admin/membership/levels", admin, {
          name: "重复",
          rank: 10,
        })
      ).status,
    ).toBe(409);
    expect(
      (await send("DELETE", "/admin/membership/levels/level-free", admin))
        .status,
    ).toBe(400);
    expect(
      (
        await send("PATCH", "/admin/membership/levels/level-free", admin, {
          rank: 5,
        })
      ).status,
    ).toBe(400);
    // VIP1 has plans, so it can only be disabled.
    expect(
      (await send("DELETE", "/admin/membership/levels/level-vip1", admin))
        .status,
    ).toBe(409);
    expect(
      (
        await send("POST", "/admin/membership/plans", admin, {
          levelId: "level-free",
          name: "x",
          durationDays: 1,
          priceCents: 0,
        })
      ).status,
    ).toBe(400);

    const vip2 = await read(
      send("POST", "/admin/membership/levels", admin, {
        name: "高级会员",
        rank: 20,
      }),
    );
    const listed = await read(
      request("/admin/membership/levels", { cookie: admin }),
    );
    expect(
      listed.find((level: { id: string }) => level.id === "level-vip1"),
    ).toMatchObject({ planCount: 3, contentCount: 0 });
    expect(
      (await send("DELETE", `/admin/membership/levels/${vip2.id}`, admin))
        .status,
    ).toBe(200);
  });

  test("members-only content: free episodes, locks, previews and media access", async () => {
    const admin = await signUp("g-admin@example.com", "admin");
    const member = await signUp("g-member@example.com");
    for (const key of [
      "vip/1.mp4",
      "vip/2.mp4",
      "vip/3.mp4",
      "vip/4.mp4",
      "preview/4.mp4",
    ])
      await media.put(key, "x");
    const drama = await read(
      send("POST", "/admin/contents", admin, {
        type: "drama",
        title: "会员剧",
        status: "published",
        levelId: "level-vip1",
        freeItemCount: 2,
      }),
    );
    expect(
      (
        await send("PATCH", `/admin/contents/${drama.id}`, admin, {
          levelId: "nope",
        })
      ).status,
    ).toBe(400);
    await send("POST", `/admin/contents/${drama.id}/items/import`, admin, {
      prefix: "vip/",
    });
    const { items } = await read(
      request(`/admin/contents/${drama.id}`, { cookie: admin }),
    );
    const [, , third, fourth] = items;
    await send(
      "PATCH",
      `/admin/contents/${drama.id}/items/${fourth.id}`,
      admin,
      { previewKey: "preview/4.mp4" },
    );

    const guestDetail = await read(request(`/contents/${drama.id}`));
    expect(guestDetail).toMatchObject({
      level: { id: "level-vip1", rank: 10 },
      freeItemCount: 2,
      viewerRank: 0,
    });
    expect(
      guestDetail.items.map((item: { free: boolean; locked: boolean }) => [
        item.free,
        item.locked,
      ]),
    ).toEqual([
      [true, false],
      [true, false],
      [false, true],
      [false, true],
    ]);
    const lockedItem = await read(
      request(`/contents/${drama.id}/items/${third.id}`),
    );
    expect(lockedItem).toMatchObject({
      locked: true,
      sourceKey: null,
      pages: [],
    });

    const status = (key: string, cookie?: string) =>
      request(`/media?key=${encodeURIComponent(key)}`, { cookie });
    expect((await status("vip/1.mp4")).headers.get("cache-control")).toContain(
      "public",
    );
    expect((await status("vip/3.mp4")).status).toBe(403);
    expect((await status("vip/3.mp4", member)).status).toBe(403);

    const { id: memberId } = await read(request("/me", { cookie: member }));
    const granted = await read(
      send("POST", `/admin/membership/users/${memberId}/grants`, admin, {
        levelId: "level-vip1",
        days: 30,
        note: "补偿",
      }),
    );
    expect(new Date(granted.expiresAt).getTime()).toBeGreaterThan(
      Date.now() + 29 * 86_400_000,
    );
    const memberMedia = await status("vip/3.mp4", member);
    expect(memberMedia.status).toBe(200);
    expect(memberMedia.headers.get("cache-control")).toContain("private");
    expect(
      await read(
        request(`/contents/${drama.id}/items/${third.id}`, { cookie: member }),
      ),
    ).toMatchObject({
      locked: false,
      sourceKey: "vip/3.mp4",
    });

    // Granting again extends from the current expiry; the history records both grants.
    const extended = await read(
      send("POST", `/admin/membership/users/${memberId}/grants`, admin, {
        levelId: "level-vip1",
        days: 30,
      }),
    );
    expect(
      new Date(extended.expiresAt).getTime() -
        new Date(granted.expiresAt).getTime(),
    ).toBe(30 * 86_400_000);
    const detail = await read(
      request(`/admin/membership/users/${memberId}`, { cookie: admin }),
    );
    expect(
      detail.grants.map((grant: { source: string }) => grant.source),
    ).toEqual(["admin", "admin"]);
    expect(detail.grants[1]).toMatchObject({
      note: "补偿",
      operator: "g-admin@example.com",
    });

    // Expired memberships stop counting.
    d1.sqlite
      .query("UPDATE user_membership SET expires_at = ? WHERE user_id = ?")
      .run(Date.now() - 1, memberId);
    expect((await status("vip/3.mp4", member)).status).toBe(403);
    expect(
      await read(request("/membership/me", { cookie: member })),
    ).toMatchObject({ rank: 0, level: null });

    // A locked episode still exposes its public preview clip.
    expect(
      await read(request(`/contents/${drama.id}/items/${fourth.id}`)),
    ).toMatchObject({ locked: true, previewKey: "preview/4.mp4" });
    expect((await status("preview/4.mp4")).status).toBe(200);
    expect((await status("vip/4.mp4")).status).toBe(403);
  });

  test("redeem codes are single use and extend the membership", async () => {
    const admin = await signUp("r-admin@example.com", "admin");
    const alice = await signUp("r-alice@example.com");
    const bob = await signUp("r-bob@example.com");
    const { batch, codes } = await read(
      send("POST", "/admin/membership/codes", admin, {
        planId: "plan-vip1-month",
        count: 3,
        batch: "双十一",
      }),
    );
    expect(batch).toBe("双十一");
    expect(codes).toHaveLength(3);
    expect(codes[0]).toMatch(/^[A-Z2-9]{16}$/);

    const typed = codes[0].toLowerCase().replace(/(.{4})(?!$)/g, "$1-");
    const redeemed = await read(
      send("POST", "/membership/redeem", alice, { code: typed }),
    );
    expect(redeemed).toMatchObject({ level: { id: "level-vip1" }, days: 30 });
    expect(
      (await send("POST", "/membership/redeem", bob, { code: codes[0] }))
        .status,
    ).toBe(400);
    expect(
      await read(request("/membership/me", { cookie: alice })),
    ).toMatchObject({ rank: 10, level: { name: "标准会员" } });

    const anonymous = await request("/auth/sign-in/anonymous", {
      method: "POST",
    });
    const guest = anonymous.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; ");
    expect(
      (await send("POST", "/membership/redeem", guest, { code: codes[1] }))
        .status,
    ).toBe(403);

    d1.sqlite
      .query("UPDATE redeem_code SET expires_at = ? WHERE code = ?")
      .run(Date.now() - 1, codes[2]);
    expect(
      (await send("POST", "/membership/redeem", bob, { code: codes[2] }))
        .status,
    ).toBe(400);

    const used = await read(
      request("/admin/membership/codes?status=used", { cookie: admin }),
    );
    expect(used.items).toEqual([
      expect.objectContaining({
        code: codes[0],
        usedBy: "r-alice@example.com",
      }),
    ]);
    expect(
      (
        await read(
          request("/admin/membership/codes?status=expired", { cookie: admin }),
        )
      ).total,
    ).toBe(1);
    expect(
      (await send("DELETE", `/admin/membership/codes/${codes[0]}`, admin))
        .status,
    ).toBe(409);
    expect(
      (await send("DELETE", `/admin/membership/codes/${codes[1]}`, admin))
        .status,
    ).toBe(200);
    expect(
      await read(request("/admin/membership/codes/batches", { cookie: admin })),
    ).toEqual([
      expect.objectContaining({ batch: "双十一", total: 2, used: 1 }),
    ]);

    const members = await read(
      request("/admin/membership/users?members=true", { cookie: admin }),
    );
    expect(members.items.map((item: { email: string }) => item.email)).toEqual([
      "r-alice@example.com",
    ]);
  });
});
