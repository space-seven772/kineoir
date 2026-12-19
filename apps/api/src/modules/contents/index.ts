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
  content,
  contentItem,
  contentStatuses,
  contentTypes,
} from "../../db/schema";
import {
  displayName,
  isKind,
  itemSourceKind,
  listAll,
  naturalCompare,
  normalizePrefix,
} from "../../lib/media";

// D1 caps bound parameters per statement at 100; each item row binds 5.
const INSERT_CHUNK = 15;

// t.UnionEnum injects `default: values[0]`, which would silently fill omitted optional fields
// (e.g. listing only drafts, or resetting status to draft on PATCH). Strip it.
function optionalEnum<const T extends readonly [string, ...string[]]>(values: T) {
  const base = t.UnionEnum(values);
  const { default: _, ...schema } = base;
  return t.Optional(schema as typeof base);
}

const contentFields = {
  title: t.String({ minLength: 1, maxLength: 200 }),
  description: t.Optional(t.Nullable(t.String({ maxLength: 5000 }))),
  author: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
  coverKey: t.Optional(t.Nullable(t.String())),
  tags: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 30 }))),
  status: optionalEnum(contentStatuses),
};

const itemFields = {
  title: t.String({ minLength: 1, maxLength: 200 }),
  sourceKey: t.String({ minLength: 1 }),
};

const idParams = t.Object({ id: t.String() });
const itemParams = t.Object({ id: t.String(), itemId: t.String() });

// Fully qualified: drizzle renders columns unqualified in single-table selects, which would bind `id` to content_item.
const itemCount = sql<number>`(select count(*) from "content_item" where "content_item"."content_id" = "content"."id")`;

async function findContent(id: string) {
  const [row] = await db.select().from(content).where(eq(content.id, id));
  return row;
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
          .select({ ...getTableColumns(content), itemCount })
          .from(content)
          .where(where)
          .orderBy(desc(content.updatedAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ value: count() }).from(content).where(where),
      ]);
      return { items, total: total?.value ?? 0, page, pageSize };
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
    async ({ body }) => {
      const [row] = await db
        .insert(content)
        .values({ id: crypto.randomUUID(), ...body })
        .returning();
      return row!;
    },
    {
      body: t.Object({ type: t.UnionEnum(contentTypes), ...contentFields }),
    },
  )
  .get(
    "/:id",
    async ({ params: { id }, status }) => {
      const row = await findContent(id);
      if (!row) return status(404, "Not Found");
      const items = await db
        .select()
        .from(contentItem)
        .where(eq(contentItem.contentId, id))
        .orderBy(asc(contentItem.sort));
      return { ...row, items };
    },
    { params: idParams },
  )
  .patch(
    "/:id",
    async ({ params: { id }, body, status }) => {
      const [row] = await db
        .update(content)
        .set(body)
        .where(eq(content.id, id))
        .returning();
      return row ?? status(404, "Not Found");
    },
    { params: idParams, body: t.Partial(t.Object(contentFields)) },
  )
  .delete(
    "/:id",
    async ({ params: { id }, status }) => {
      // Items first: don't rely on D1 enforcing the cascade.
      const [, deleted] = await db.batch([
        db.delete(contentItem).where(eq(contentItem.contentId, id)),
        db.delete(content).where(eq(content.id, id)).returning(),
      ]);
      return deleted.length ? { id } : status(404, "Not Found");
    },
    { params: idParams },
  )
  .post(
    "/:id/items",
    async ({ params: { id }, body, status }) => {
      if (!(await findContent(id))) return status(404, "Not Found");
      const [[row]] = await db.batch([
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
      return row!;
    },
    { params: idParams, body: t.Object(itemFields) },
  )
  // Creates one episode/chapter per matching file (or, for comics, per sub-folder) under an R2 prefix.
  // Keys that are already attached are skipped, so re-importing a folder only adds new files.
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
      const values = sources
        .filter((key) => !known.has(key))
        .map((sourceKey) => ({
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
          .where(
            and(eq(contentItem.id, itemId), eq(contentItem.contentId, id)),
          )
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
          .where(
            and(eq(contentItem.id, itemId), eq(contentItem.contentId, id)),
          )
          .returning(),
        touch(id),
      ]);
      return deleted.length ? { id: itemId } : status(404, "Not Found");
    },
    { params: itemParams },
  );
