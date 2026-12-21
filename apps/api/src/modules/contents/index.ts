import { env } from "cloudflare:workers";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  like,
  max,
  sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { db } from "../../db";
import {
  comment,
  content,
  contentFavorite,
  contentItem,
  contentLike,
  contentShare,
  contentStats,
  contentStatuses,
  contentTag,
  contentTypes,
  membershipLevel,
  videoFormats,
  type ContentType,
  type VideoFormat,
} from "../../db/schema";
import { recountStats, statsFields } from "../../lib/interactions";
import {
  displayName,
  isKind,
  itemSourceKind,
  listAll,
  naturalCompare,
  normalizePrefix,
} from "../../lib/media";
import { membershipErrors } from "../../lib/membership";
import { replaceContentTags, withTags } from "../../lib/tags";
import { optionalEnum, tagName } from "../../lib/validation";

// D1 caps bound parameters per statement at 100; each item row binds 6.
const INSERT_CHUNK = 15;

// JSON, not text: Eden parses chunked text/* responses as streams, hiding the message.
const movieFull = { message: "电影只能有一个视频，请先删除现有视频或改为剧集" };
const movieTooMany = { message: "该视频已有多集，不能改为电影" };

// `format` only applies to videos; other types always store null.
const formatFor = (type: ContentType, format: VideoFormat | undefined) =>
  type === "video" ? (format ?? "series") : null;

const isMovie = (row: { type: ContentType; format: VideoFormat | null }) =>
  row.type === "video" && row.format === "movie";

const contentFields = {
  title: t.String({ minLength: 1, maxLength: 200 }),
  description: t.Optional(t.Nullable(t.String({ maxLength: 5000 }))),
  author: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
  coverKey: t.Optional(t.Nullable(t.String())),
  format: optionalEnum(videoFormats),
  // Membership level required to watch/read; null = free.
  levelId: t.Optional(t.Nullable(t.String())),
  freeItemCount: t.Optional(t.Integer({ minimum: 0, maximum: 100_000 })),
  // Tag names; unknown names are created as tags of the content's type.
  tags: t.Optional(t.Array(tagName, { maxItems: 20 })),
  status: optionalEnum(contentStatuses),
};

const itemFields = {
  title: t.String({ minLength: 1, maxLength: 200 }),
  sourceKey: t.String({ minLength: 1 }),
  coverKey: t.Optional(t.Nullable(t.String())),
  previewKey: t.Optional(t.Nullable(t.String())),
};

const idParams = t.Object({ id: t.String() });
const itemParams = t.Object({ id: t.String(), itemId: t.String() });

// Fully qualified: drizzle renders columns unqualified in single-table selects, which would bind `id` to content_item.
export const itemCount = sql<number>`(select count(*) from "content_item" where "content_item"."content_id" = "content"."id")`;

async function findContent(id: string) {
  const [row] = await db.select().from(content).where(eq(content.id, id));
  return row;
}

async function levelExists(levelId: string | null | undefined) {
  if (!levelId) return true;
  const [row] = await db
    .select({ id: membershipLevel.id })
    .from(membershipLevel)
    .where(eq(membershipLevel.id, levelId));
  return Boolean(row);
}

async function interactionStats(id: string) {
  const [[stats], shares] = await db.batch([
    db
      .select(statsFields)
      .from(content)
      .leftJoin(contentStats, eq(contentStats.contentId, content.id))
      .where(eq(content.id, id)),
    db
      .select({ channel: contentShare.channel, count: count() })
      .from(contentShare)
      .where(eq(contentShare.contentId, id))
      .groupBy(contentShare.channel),
  ]);
  return { ...stats!, shares };
}

async function countItems(contentId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(contentItem)
    .where(eq(contentItem.contentId, contentId));
  return row?.value ?? 0;
}

async function nextSort(contentId: string) {
  const [row] = await db
    .select({ value: max(contentItem.sort) })
    .from(contentItem)
    .where(eq(contentItem.contentId, contentId));
  return (row?.value ?? 0) + 1;
}

const touch = (id: string) =>
  db.update(content).set({ updatedAt: new Date() }).where(eq(content.id, id));

export const contents = new Elysia({
  name: "module.contents",
  prefix: "/admin/contents",
})
  .use(auth)
  .guard({ admin: true })
  .get(
    "/",
    async ({ query }) => {
      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 20;
      const where = and(
        query.type ? eq(content.type, query.type) : undefined,
        query.status ? eq(content.status, query.status) : undefined,
        query.q ? like(content.title, `%${query.q}%`) : undefined,
      );
      const [items, [total]] = await Promise.all([
        db
          .select({
            ...getTableColumns(content),
            itemCount,
            stats: statsFields,
          })
          .from(content)
          .leftJoin(contentStats, eq(contentStats.contentId, content.id))
          .where(where)
          .orderBy(desc(content.updatedAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ value: count() }).from(content).where(where),
      ]);
      return {
        items: await withTags(items),
        total: total?.value ?? 0,
        page,
        pageSize,
      };
    },
    {
      query: t.Object({
        type: optionalEnum(contentTypes),
        status: optionalEnum(contentStatuses),
        q: t.Optional(t.String()),
        page: t.Optional(t.Numeric({ minimum: 1 })),
        pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
      }),
    },
  )
  .post(
    "/",
    async ({ body: { tags = [], format, ...fields }, status }) => {
      if (!(await levelExists(fields.levelId)))
        return status(400, membershipErrors.levelNotFound);
      const id = crypto.randomUUID();
      const [[row]] = await db.batch([
        db
          .insert(content)
          .values({ id, ...fields, format: formatFor(fields.type, format) })
          .returning(),
        ...(await replaceContentTags(id, fields.type, tags)),
      ]);
      const [result] = await withTags([row!]);
      return result!;
    },
    {
      body: t.Object({ type: t.UnionEnum(contentTypes), ...contentFields }),
    },
  )
  .get(
    "/:id",
    async ({ params: { id }, status }) => {
      const found = await findContent(id);
      if (!found) return status(404, "Not Found");
      const [row] = await withTags([found]);
      const items = await db
        .select()
        .from(contentItem)
        .where(eq(contentItem.contentId, id))
        .orderBy(asc(contentItem.sort));
      return { ...row!, items, stats: await interactionStats(id) };
    },
    { params: idParams },
  )
  .patch(
    "/:id",
    async ({ params: { id }, body: { tags, format, ...fields }, status }) => {
      const existing = await findContent(id);
      if (!existing) return status(404, "Not Found");
      if (!(await levelExists(fields.levelId)))
        return status(400, membershipErrors.levelNotFound);
      const nextFormat =
        existing.type === "video" ? (format ?? existing.format) : null;
      if (
        nextFormat === "movie" &&
        existing.format !== "movie" &&
        (await countItems(id)) > 1
      )
        return status(409, movieTooMany);
      const [[row]] = await db.batch([
        db
          .update(content)
          .set({ ...fields, format: nextFormat, updatedAt: new Date() })
          .where(eq(content.id, id))
          .returning(),
        ...(tags ? await replaceContentTags(id, existing.type, tags) : []),
      ]);
      const [result] = await withTags([row!]);
      return result!;
    },
    { params: idParams, body: t.Partial(t.Object(contentFields)) },
  )
  .delete(
    "/:id",
    async ({ params: { id }, status }) => {
      // Children first: don't rely on D1 enforcing the cascade.
      const results = await db.batch([
        db.delete(comment).where(eq(comment.contentId, id)),
        db.delete(contentLike).where(eq(contentLike.contentId, id)),
        db.delete(contentFavorite).where(eq(contentFavorite.contentId, id)),
        db.delete(contentShare).where(eq(contentShare.contentId, id)),
        db.delete(contentStats).where(eq(contentStats.contentId, id)),
        db.delete(contentItem).where(eq(contentItem.contentId, id)),
        db.delete(contentTag).where(eq(contentTag.contentId, id)),
        db.delete(content).where(eq(content.id, id)).returning(),
      ]);
      return results[7].length ? { id } : status(404, "Not Found");
    },
    { params: idParams },
  )
  // Rebuilds the counters from the source rows (a repair tool; triggers normally keep them exact).
  .post(
    "/:id/stats/recount",
    async ({ params: { id }, status }) => {
      if (!(await findContent(id))) return status(404, "Not Found");
      await recountStats(id);
      return interactionStats(id);
    },
    { params: idParams },
  )
  .post(
    "/:id/items",
    async ({ params: { id }, body, status }) => {
      const row = await findContent(id);
      if (!row) return status(404, "Not Found");
      if (isMovie(row) && (await countItems(id)) > 0)
        return status(409, movieFull);
      const [[inserted]] = await db.batch([
        db
          .insert(contentItem)
          .values({
            id: crypto.randomUUID(),
            contentId: id,
            sort: await nextSort(id),
            ...body,
          })
          .returning(),
        touch(id),
      ]);
      return inserted!;
    },
    { params: idParams, body: t.Object(itemFields) },
  )
  // Creates one episode/chapter per matching file (or, for comics, per sub-folder) under an R2 prefix.
  // Keys that are already attached are skipped, so re-importing a folder only adds new files.
  // A movie takes only the first file, and nothing once it has its video.
  .post(
    "/:id/items/import",
    async ({ params: { id }, body, status }) => {
      const row = await findContent(id);
      if (!row) return status(404, "Not Found");

      const prefix = normalizePrefix(body.prefix);
      const { objects, folders } = await listAll(env.MEDIA, prefix);
      const kind = itemSourceKind[row.type];
      const sources =
        row.type === "comic"
          ? folders.length
            ? folders
            : objects.some((object) => isKind(object.key, kind))
              ? [prefix]
              : []
          : objects
              .map((object) => object.key)
              .filter((key) => isKind(key, kind));
      sources.sort(naturalCompare);

      const existing = await db
        .select({ sourceKey: contentItem.sourceKey })
        .from(contentItem)
        .where(eq(contentItem.contentId, id));
      const known = new Set(existing.map((item) => item.sourceKey));
      let sort = await nextSort(id);
      const fresh = sources.filter((key) => !known.has(key));
      if (isMovie(row)) fresh.splice(Math.max(0, 1 - existing.length));
      const values = fresh.map((sourceKey) => ({
        id: crypto.randomUUID(),
        contentId: id,
        sort: sort++,
        title: displayName(sourceKey) || row.title,
        sourceKey,
      }));

      if (values.length) {
        const inserts = [];
        for (let i = 0; i < values.length; i += INSERT_CHUNK) {
          inserts.push(
            db.insert(contentItem).values(values.slice(i, i + INSERT_CHUNK)),
          );
        }
        await db.batch([touch(id), ...inserts]);
      }
      return {
        created: values.length,
        skipped: sources.length - values.length,
      };
    },
    { params: idParams, body: t.Object({ prefix: t.String() }) },
  )
  .put(
    "/:id/items/order",
    async ({ params: { id }, body }) => {
      await db.batch([
        touch(id),
        ...body.ids.map((itemId, index) =>
          db
            .update(contentItem)
            .set({ sort: index + 1 })
            .where(
              and(eq(contentItem.id, itemId), eq(contentItem.contentId, id)),
            ),
        ),
      ]);
      return { ids: body.ids };
    },
    {
      params: idParams,
      body: t.Object({ ids: t.Array(t.String(), { maxItems: 1000 }) }),
    },
  )
  .patch(
    "/:id/items/:itemId",
    async ({ params: { id, itemId }, body, status }) => {
      const [[row]] = await db.batch([
        db
          .update(contentItem)
          .set(body)
          .where(and(eq(contentItem.id, itemId), eq(contentItem.contentId, id)))
          .returning(),
        touch(id),
      ]);
      return row ?? status(404, "Not Found");
    },
    { params: itemParams, body: t.Partial(t.Object(itemFields)) },
  )
  .delete(
    "/:id/items/:itemId",
    async ({ params: { id, itemId }, status }) => {
      const [deleted] = await db.batch([
        db
          .delete(contentItem)
          .where(and(eq(contentItem.id, itemId), eq(contentItem.contentId, id)))
          .returning(),
        touch(id),
      ]);
      return deleted.length ? { id: itemId } : status(404, "Not Found");
    },
    { params: itemParams },
  );
