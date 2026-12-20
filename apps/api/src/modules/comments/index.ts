// Comment moderation. Hiding/showing flips `status`; the triggers adjust comment/reply counters once per
// actual transition, so repeated or concurrent requests can't double count.
import { and, count, desc, eq, like, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { db } from "../../db";
import {
  comment,
  commentStatuses,
  content,
  contentItem,
  contentTypes,
  user,
} from "../../db/schema";
import { optionalEnum } from "../../lib/validation";

const idParams = t.Object({ id: t.String() });
const notFound = { message: "评论不存在或已被作者删除" };

const replyToUser = alias(user, "reply_to_user");

export const comments = new Elysia({
  name: "module.comments",
  prefix: "/admin/comments",
})
  .use(auth)
  .guard({ admin: true })
  .get(
    "/",
    async ({ query }) => {
      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 20;
      const where = and(
        query.contentId ? eq(comment.contentId, query.contentId) : undefined,
        query.type ? eq(content.type, query.type) : undefined,
        query.status ? eq(comment.status, query.status) : undefined,
        query.userId ? eq(comment.userId, query.userId) : undefined,
        query.q ? like(comment.body, `%${query.q}%`) : undefined,
      );
      const [items, [total]] = await Promise.all([
        db
          .select({
            id: comment.id,
            body: comment.body,
            status: comment.status,
            parentId: comment.parentId,
            replyCount: comment.replyCount,
            createdAt: comment.createdAt,
            content: {
              id: content.id,
              type: content.type,
              title: content.title,
            },
            item: { id: contentItem.id, title: contentItem.title },
            user: { id: user.id, name: user.name, email: user.email },
            replyTo: { id: replyToUser.id, name: replyToUser.name },
          })
          .from(comment)
          .innerJoin(content, eq(content.id, comment.contentId))
          .innerJoin(user, eq(user.id, comment.userId))
          .leftJoin(contentItem, eq(contentItem.id, comment.itemId))
          .leftJoin(replyToUser, eq(replyToUser.id, comment.replyToUserId))
          .where(where)
          .orderBy(desc(comment.createdAt), desc(comment.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db
          .select({ value: count() })
          .from(comment)
          .innerJoin(content, eq(content.id, comment.contentId))
          .where(where),
      ]);
      return { items, total: total?.value ?? 0, page, pageSize };
    },
    {
      query: t.Object({
        contentId: t.Optional(t.String()),
        type: optionalEnum(contentTypes),
        status: optionalEnum(commentStatuses),
        userId: t.Optional(t.String()),
        q: t.Optional(t.String()),
        page: t.Optional(t.Numeric({ minimum: 1 })),
        pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
      }),
    },
  )
  // Author-deleted comments are final; admins can only toggle visible/hidden.
  .patch(
    "/:id",
    async ({ params: { id }, body, status }) => {
      const [row] = await db
        .update(comment)
        .set({ status: body.status, updatedAt: new Date() })
        .where(and(eq(comment.id, id), ne(comment.status, "deleted")))
        .returning({ id: comment.id, status: comment.status });
      return row ?? status(404, notFound);
    },
    {
      params: idParams,
      body: t.Object({ status: t.UnionEnum(["visible", "hidden"]) }),
    },
  )
  // Permanently deletes a comment and, for a top-level comment, its replies.
  .delete(
    "/:id",
    async ({ params: { id }, status }) => {
      // Replies first: don't rely on D1 enforcing the cascade.
      const [, deleted] = await db.batch([
        db.delete(comment).where(eq(comment.parentId, id)),
        db
          .delete(comment)
          .where(eq(comment.id, id))
          .returning({ id: comment.id }),
      ]);
      return deleted.length ? { id } : status(404, notFound);
    },
    { params: idParams },
  );
