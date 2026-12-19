import { and, asc, count, eq, ne } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { db } from "../../db";
import {
  contentTag,
  contentTypes,
  tag,
  type ContentType,
} from "../../db/schema";
import { nextTagSort } from "../../lib/tags";
import { tagName } from "../../lib/validation";

const idParams = t.Object({ id: t.String() });

// JSON, not text: Eden parses chunked text/* responses as streams, hiding the message.
const conflict = { message: "标签已存在" };
const emptyName = { message: "标签名不能为空" };

async function nameTaken(type: ContentType, name: string, exceptId?: string) {
  const [row] = await db
    .select({ id: tag.id })
    .from(tag)
    .where(
      and(
        eq(tag.type, type),
        eq(tag.name, name),
        exceptId ? ne(tag.id, exceptId) : undefined,
      ),
    );
  return Boolean(row);
}

export const tags = new Elysia({ name: "module.tags", prefix: "/admin/tags" })
  .use(auth)
  .guard({ admin: true })
  .get(
    "/",
    ({ query }) =>
      db
        .select({
          id: tag.id,
          type: tag.type,
          name: tag.name,
          sort: tag.sort,
          contentCount: count(contentTag.contentId),
        })
        .from(tag)
        .leftJoin(contentTag, eq(contentTag.tagId, tag.id))
        .where(eq(tag.type, query.type))
        .groupBy(tag.id)
        .orderBy(asc(tag.sort), asc(tag.name)),
    { query: t.Object({ type: t.UnionEnum(contentTypes) }) },
  )
  .post(
    "/",
    async ({ body, status }) => {
      const name = body.name.trim();
      if (!name) return status(400, emptyName);
      if (await nameTaken(body.type, name)) return status(409, conflict);
      const [row] = await db
        .insert(tag)
        .values({
          id: crypto.randomUUID(),
          type: body.type,
          name,
          sort: await nextTagSort(body.type),
        })
        .returning();
      return { ...row!, contentCount: 0 };
    },
    { body: t.Object({ type: t.UnionEnum(contentTypes), name: tagName }) },
  )
  .patch(
    "/:id",
    async ({ params: { id }, body, status }) => {
      const [existing] = await db.select().from(tag).where(eq(tag.id, id));
      if (!existing) return status(404, "Not Found");
      const name = body.name.trim();
      if (!name) return status(400, emptyName);
      if (await nameTaken(existing.type, name, id))
        return status(409, conflict);
      const [row] = await db
        .update(tag)
        .set({ name, updatedAt: new Date() })
        .where(eq(tag.id, id))
        .returning();
      return row!;
    },
    { params: idParams, body: t.Object({ name: tagName }) },
  )
  .delete(
    "/:id",
    async ({ params: { id }, status }) => {
      // Links first: don't rely on D1 enforcing the cascade.
      const [, deleted] = await db.batch([
        db.delete(contentTag).where(eq(contentTag.tagId, id)),
        db.delete(tag).where(eq(tag.id, id)).returning(),
      ]);
      return deleted.length ? { id } : status(404, "Not Found");
    },
    { params: idParams },
  );
