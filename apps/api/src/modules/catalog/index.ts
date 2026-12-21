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
  or,
  sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { db } from "../../db";
import {
  content,
  contentItem,
  contentStats,
  contentTag,
  contentTypes,
  membershipLevel,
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
import {
  itemAccess,
  itemPositionField,
  levelSummary,
  membershipErrors,
  rankFromHeaders,
  requiredRankField,
  viewerRank,
} from "../../lib/membership";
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
  freeItemCount: content.freeItemCount,
  // Required membership level; null = free.
  level: levelSummary,
  updatedAt: content.updatedAt,
  itemCount,
  stats: statsFields,
};

// Covers, episode covers and preview clips of published content are public.
async function isPublicKey(key: string) {
  const row = await db.get<{ ok: number }>(sql`select exists(
    select 1 from ${content}
    where ${content.status} = 'published' and ${content.coverKey} = ${key}
    union all
    select 1 from ${contentItem} inner join ${content} on ${content.id} = ${contentItem.contentId}
    where ${content.status} = 'published'
    and (${contentItem.coverKey} = ${key} or ${contentItem.previewKey} = ${key})
  ) as ok`);
  return Boolean(row?.ok);
}

// Episode/chapter files, and pages inside a published comic chapter folder, follow the content's membership rule.
// Returns null when the key belongs to no published item, else the rank needed to read it (0 = free).
async function sourceRank(key: string) {
  const folder = sql`rtrim(${contentItem.sourceKey}, '/') || '/'`;
  const rows = await db
    .select({
      requiredRank: requiredRankField,
      freeItemCount: content.freeItemCount,
      position: itemPositionField,
    })
    .from(contentItem)
    .innerJoin(content, eq(content.id, contentItem.contentId))
    .where(
      and(
        eq(content.status, "published"),
        or(
          eq(contentItem.sourceKey, key),
          and(
            eq(content.type, "comic"),
            sql`substr(${key}, 1, length(${folder})) = ${folder}`,
          ),
        ),
      ),
    );
  if (!rows.length) return null;
  return Math.min(
    ...rows.map((row) =>
      itemAccess(row, row.position, 0).free ? 0 : (row.requiredRank ?? 0),
    ),
  );
}

const idParams = t.Object({ id: t.String() });

export const catalog = new Elysia({ name: "module.catalog" })
  .use(auth)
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
          .leftJoin(membershipLevel, eq(membershipLevel.id, content.levelId))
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
  // `free`: open to everyone; `locked`: needs a higher membership level than the viewer has.
  .get(
    "/contents/:id",
    async ({ params: { id }, status, viewer }) => {
      const [row] = await db
        .select(summaryFields)
        .from(content)
        .leftJoin(contentStats, eq(contentStats.contentId, content.id))
        .leftJoin(membershipLevel, eq(membershipLevel.id, content.levelId))
        .where(isPublished(id));
      if (!row) return status(404, errors.notFound);
      const [[result], items, rank] = await Promise.all([
        withTags([row]),
        db
          .select({
            id: contentItem.id,
            title: contentItem.title,
            sort: contentItem.sort,
            coverKey: contentItem.coverKey,
            previewKey: contentItem.previewKey,
          })
          .from(contentItem)
          .where(eq(contentItem.contentId, id))
          .orderBy(asc(contentItem.sort), asc(contentItem.id)),
        viewerRank(viewer?.id),
      ]);
      const rule = {
        requiredRank: row.level?.rank ?? null,
        freeItemCount: row.freeItemCount,
      };
      return {
        ...result!,
        viewerRank: rank,
        items: items.map((item, index) => ({
          ...item,
          ...itemAccess(rule, index + 1, rank),
        })),
      };
    },
    { params: idParams, viewer: true },
  )
  // One episode/chapter. Comic chapters also list their page images, natural-sorted.
  // A locked item hides its source and pages; `previewKey` (if any) is a public trial clip.
  .get(
    "/contents/:id/items/:itemId",
    async ({ params: { id, itemId }, status, viewer }) => {
      const [[row], rank] = await Promise.all([
        db
          .select({
            id: contentItem.id,
            title: contentItem.title,
            sort: contentItem.sort,
            sourceKey: contentItem.sourceKey,
            coverKey: contentItem.coverKey,
            previewKey: contentItem.previewKey,
            type: content.type,
            freeItemCount: content.freeItemCount,
            position: itemPositionField,
            level: levelSummary,
          })
          .from(contentItem)
          .innerJoin(content, eq(content.id, contentItem.contentId))
          .leftJoin(membershipLevel, eq(membershipLevel.id, content.levelId))
          .where(and(eq(contentItem.id, itemId), isPublished(id))),
        viewerRank(viewer?.id),
      ]);
      if (!row) return status(404, errors.itemNotFound);
      const { freeItemCount, position, sourceKey, ...item } = row;
      const access = itemAccess(
        { requiredRank: row.level?.rank ?? null, freeItemCount },
        position,
        rank,
      );
      if (access.locked)
        return { ...item, ...access, sourceKey: null, pages: [] as string[] };
      const pages =
        row.type === "comic"
          ? (await listAll(env.MEDIA, normalizePrefix(sourceKey))).objects
              .map((object) => object.key)
              .filter((key) => isKind(key, "image"))
              .toSorted(naturalCompare)
          : [];
      return {
        ...item,
        ...access,
        sourceKey: sourceKey as string | null,
        pages,
      };
    },
    {
      params: t.Object({ id: t.String(), itemId: t.String() }),
      viewer: true,
    },
  )
  // Members-only files are checked against the viewer's level and kept out of shared caches.
  .get(
    "/media",
    async ({ query: { key }, request, status }) => {
      let cacheControl = "public, max-age=3600";
      if (!(await isPublicKey(key))) {
        const required = await sourceRank(key);
        if (required === null) return status(404, "Not Found");
        if (required > 0) {
          if ((await rankFromHeaders(request.headers)) < required)
            return status(403, membershipErrors.required);
          cacheControl = "private, max-age=3600";
        }
      }
      return (
        (await serveObject(env.MEDIA, key, request, cacheControl)) ??
        status(404, "Not Found")
      );
    },
    { query: t.Object({ key: t.String({ minLength: 1 }) }) },
  );
