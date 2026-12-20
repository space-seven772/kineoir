// Public, read-only catalogue for apps/www: only `published` content and its media are exposed.
import { env } from "cloudflare:workers";
import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  inArray,
  like,
  sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { db } from "../../db";
import {
  content,
  contentItem,
  contentStats,
  contentTag,
  contentTypes,
  tag,
} from "../../db/schema";
import { errors, statsFields } from "../../lib/interactions";
import {
  isKind,
  listAll,
  naturalCompare,
  normalizePrefix,
  serveObject,
} from "../../lib/media";
import { withTags } from "../../lib/tags";
import { optionalEnum } from "../../lib/validation";
import { itemCount } from "../contents";

const isPublished = (id: string) =>
  and(eq(content.id, id), eq(content.status, "published"));

const summaryFields = {
  id: content.id,
  type: content.type,
  title: content.title,
  description: content.description,
  author: content.author,
  coverKey: content.coverKey,
  format: content.format,
  updatedAt: content.updatedAt,
  itemCount,
  stats: statsFields,
};

// A key is public when it is a published content's cover, episode/chapter file or episode cover,
// or a page inside a published comic chapter folder.
async function isPublicKey(key: string) {
  const folder = sql`rtrim(${contentItem.sourceKey}, '/') || '/'`;
  const row = await db.get<{ ok: number }>(sql`select exists(
    select 1 from ${content}
    where ${content.status} = 'published' and ${content.coverKey} = ${key}
    union all
    select 1 from ${contentItem} inner join ${content} on ${content.id} = ${contentItem.contentId}
    where ${content.status} = 'published' and (
      ${contentItem.sourceKey} = ${key}
      or ${contentItem.coverKey} = ${key}
      or (${content.type} = 'comic' and substr(${key}, 1, length(${folder})) = ${folder})
    )
  ) as ok`);
  return Boolean(row?.ok);
}

const idParams = t.Object({ id: t.String() });

export const catalog = new Elysia({ name: "module.catalog" })
  .get(
    "/contents",
    async ({ query }) => {
      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 24;
      const where = and(
        eq(content.status, "published"),
        query.type ? eq(content.type, query.type) : undefined,
        query.q ? like(content.title, `%${query.q}%`) : undefined,
        query.tag
          ? inArray(
              content.id,
              db
                .select({ id: contentTag.contentId })
                .from(contentTag)
                .innerJoin(tag, eq(tag.id, contentTag.tagId))
                .where(
                  and(
                    eq(tag.name, query.tag),
                    query.type ? eq(tag.type, query.type) : undefined,
                  ),
                ),
            )
          : undefined,
      );
      const [items, [total]] = await Promise.all([
        db
          .select(summaryFields)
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
        q: t.Optional(t.String({ maxLength: 100 })),
        tag: t.Optional(t.String({ maxLength: 30 })),
        page: t.Optional(t.Numeric({ minimum: 1 })),
        pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
      }),
    },
  )
  // Tags of a section that have at least one published content, for list filters.
  .get(
    "/tags",
    ({ query }) =>
      db
        .select({
          id: tag.id,
          name: tag.name,
          contentCount: countDistinct(content.id),
        })
        .from(tag)
        .innerJoin(contentTag, eq(contentTag.tagId, tag.id))
        .innerJoin(
          content,
          and(
            eq(content.id, contentTag.contentId),
            eq(content.status, "published"),
          ),
        )
        .where(eq(tag.type, query.type))
        .groupBy(tag.id)
        .orderBy(asc(tag.sort), asc(tag.name)),
    { query: t.Object({ type: t.UnionEnum(contentTypes) }) },
  )
  .get(
    "/contents/:id",
    async ({ params: { id }, status }) => {
      const [row] = await db
        .select(summaryFields)
        .from(content)
        .leftJoin(contentStats, eq(contentStats.contentId, content.id))
        .where(isPublished(id));
      if (!row) return status(404, errors.notFound);
      const [[result], items] = await Promise.all([
        withTags([row]),
        db
          .select({
            id: contentItem.id,
            title: contentItem.title,
            sort: contentItem.sort,
            coverKey: contentItem.coverKey,
          })
          .from(contentItem)
          .where(eq(contentItem.contentId, id))
          .orderBy(asc(contentItem.sort)),
      ]);
      return { ...result!, items };
    },
    { params: idParams },
  )
  // One episode/chapter. Comic chapters also list their page images, natural-sorted.
  .get(
    "/contents/:id/items/:itemId",
    async ({ params: { id, itemId }, status }) => {
      const [row] = await db
        .select({
          id: contentItem.id,
          title: contentItem.title,
          sort: contentItem.sort,
          sourceKey: contentItem.sourceKey,
          coverKey: contentItem.coverKey,
          type: content.type,
        })
        .from(contentItem)
        .innerJoin(content, eq(content.id, contentItem.contentId))
        .where(and(eq(contentItem.id, itemId), isPublished(id)));
      if (!row) return status(404, errors.itemNotFound);
      const pages =
        row.type === "comic"
          ? (await listAll(env.MEDIA, normalizePrefix(row.sourceKey))).objects
              .map((object) => object.key)
              .filter((key) => isKind(key, "image"))
              .toSorted(naturalCompare)
          : [];
      return { ...row, pages };
    },
    { params: t.Object({ id: t.String(), itemId: t.String() }) },
  )
  .get(
    "/media",
    async ({ query: { key }, request, status }) => {
      if (!(await isPublicKey(key))) return status(404, "Not Found");
      return (
        (await serveObject(env.MEDIA, key, request, "public, max-age=3600")) ??
        status(404, "Not Found")
      );
    },
    { query: t.Object({ key: t.String({ minLength: 1 }) }) },
  );
