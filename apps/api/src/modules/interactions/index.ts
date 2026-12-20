// User-facing likes, favorites, shares and comments on published content.
//
// Concurrency: like/favorite are idempotent PUT/DELETE (INSERT … ON CONFLICT DO NOTHING / DELETE), so
// double clicks, retries and racing requests converge on one row. Counters are updated by triggers in the
// same statement, and each write is batched (one D1 transaction) with the read of the resulting state.
// Inserts are guarded in SQL (`INSERT … SELECT … WHERE <content is published>`) rather than by a separate
// check, so content that is unpublished or deleted concurrently can't gain interactions.
import { env } from "cloudflare:workers";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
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
  contentTypes,
  shareChannels,
  user,
  type CommentStatus,
  type ShareChannel,
} from "../../db/schema";
import {
  allow,
  cursorQuery,
  decodeCursor,
  errors,
  page,
  statsFields,
} from "../../lib/interactions";
import { optionalEnum } from "../../lib/validation";

const idParams = t.Object({ id: t.String() });

const isPublished = (id: string) =>
  and(eq(content.id, id), eq(content.status, "published"));

type Reactions = typeof contentLike | typeof contentFavorite;

/** Counters plus the user's own like/favorite flags, in one statement. */
function interactionState(contentId: string, userId: string | undefined) {
  const flag = (table: Reactions, name: string) =>
    (userId
      ? sql`exists(select 1 from ${table} where ${table.contentId} = ${contentId} and ${table.userId} = ${userId})`
      : sql`0`
    )
      .mapWith(Boolean)
      .as(name);
  return db
    .select({
      status: content.status,
      ...statsFields,
      liked: flag(contentLike, "liked"),
      favorited: flag(contentFavorite, "favorited"),
    })
    .from(content)
    .leftJoin(contentStats, eq(contentStats.contentId, content.id))
    .where(eq(content.id, contentId));
}

type State = Awaited<ReturnType<typeof interactionState>>[number];
const withoutStatus = ({
  likeCount,
  favoriteCount,
  commentCount,
  shareCount,
  liked,
  favorited,
}: State) => ({
  likeCount,
  favoriteCount,
  commentCount,
  shareCount,
  liked,
  favorited,
});

async function setReaction(
  table: Reactions,
  contentId: string,
  userId: string,
  on: boolean,
) {
  const write = on
    ? db
        .insert(table)
        .select(
          db
            .select({
              userId: sql<string>`${userId}`.as("user_id"),
              contentId: content.id,
              createdAt: sql<Date>`${Date.now()}`.as("created_at"),
            })
            .from(content)
            .where(isPublished(contentId)),
        )
        .onConflictDoNothing()
    : db
        .delete(table)
        .where(and(eq(table.userId, userId), eq(table.contentId, contentId)));
  const [, [state]] = await db.batch([
    write,
    interactionState(contentId, userId),
  ]);
  // Removing a reaction is allowed after the content is unpublished; adding one is not.
  if (!state || (on && state.status !== "published")) return undefined;
  return withoutStatus(state);
}

const replyToUser = alias(user, "reply_to_user");

// Joins three tables with clashing column names: never run inside db.batch, which maps D1 rows by
// column name (drizzle's d1ToRawMapping) and would scramble the result.
function selectComments() {
  return db
    .select({
      id: comment.id,
      contentId: comment.contentId,
      itemId: comment.itemId,
      parentId: comment.parentId,
      body: comment.body,
      status: comment.status,
      replyCount: comment.replyCount,
      createdAt: comment.createdAt,
      user: { id: user.id, name: user.name, image: user.image },
      replyTo: { id: replyToUser.id, name: replyToUser.name },
    })
    .from(comment)
    .innerJoin(user, eq(user.id, comment.userId))
    .leftJoin(replyToUser, eq(replyToUser.id, comment.replyToUserId));
}
type CommentRow = Awaited<ReturnType<typeof selectComments>>[number];

// Hidden/deleted top-level comments with replies stay as placeholders, without body or author.
const present = (viewerId: string | undefined) => (row: CommentRow) => {
  const visible = row.status === "visible";
  return {
    ...row,
    body: visible ? row.body : null,
    user: visible ? row.user : null,
    mine: visible && row.user.id === viewerId,
  };
};

const REPLY_PREVIEW = 3;

export const interactions = new Elysia({ name: "module.interactions" })
  .use(auth)
  .get(
    "/contents/:id/interactions",
    async ({ params: { id }, viewer, status }) => {
      const [state] = await interactionState(id, viewer?.id);
      if (!state || state.status !== "published")
        return status(404, errors.notFound);
      return withoutStatus(state);
    },
    { viewer: true, params: idParams },
  )
  .put(
    "/contents/:id/like",
    async ({ params: { id }, user, status }) => {
      if (!(await allow(env.INTERACTION_LIMITER, user.id)))
        return status(429, errors.tooMany);
      const state = await setReaction(contentLike, id, user.id, true);
      return state ?? status(404, errors.notFound);
    },
    { auth: true, params: idParams },
  )
  .delete(
    "/contents/:id/like",
    async ({ params: { id }, user, status }) => {
      if (!(await allow(env.INTERACTION_LIMITER, user.id)))
        return status(429, errors.tooMany);
      const state = await setReaction(contentLike, id, user.id, false);
      return state ?? status(404, errors.notFound);
    },
    { auth: true, params: idParams },
  )
  .put(
    "/contents/:id/favorite",
    async ({ params: { id }, user, status }) => {
      if (!(await allow(env.INTERACTION_LIMITER, user.id)))
        return status(429, errors.tooMany);
      const state = await setReaction(contentFavorite, id, user.id, true);
      return state ?? status(404, errors.notFound);
    },
    { auth: true, params: idParams },
  )
  .delete(
    "/contents/:id/favorite",
    async ({ params: { id }, user, status }) => {
      if (!(await allow(env.INTERACTION_LIMITER, user.id)))
        return status(429, errors.tooMany);
      const state = await setReaction(contentFavorite, id, user.id, false);
      return state ?? status(404, errors.notFound);
    },
    { auth: true, params: idParams },
  )
  // Every share is counted (append-only log); the rate limiter caps inflation.
  .post(
    "/contents/:id/shares",
    async ({ params: { id }, body, user, status }) => {
      if (!(await allow(env.INTERACTION_LIMITER, user.id)))
        return status(429, errors.tooMany);
      const [inserted, [state]] = await db.batch([
        db
          .insert(contentShare)
          .select(
            db
              .select({
                id: sql<string>`${crypto.randomUUID()}`.as("id"),
                contentId: content.id,
                userId: sql<string>`${user.id}`.as("user_id"),
                channel: sql<ShareChannel>`${body.channel ?? "link"}`.as(
                  "channel",
                ),
                createdAt: sql<Date>`${Date.now()}`.as("created_at"),
              })
              .from(content)
              .where(isPublished(id)),
          )
          .returning({ id: contentShare.id }),
        interactionState(id, user.id),
      ]);
      if (!inserted.length || !state) return status(404, errors.notFound);
      return withoutStatus(state);
    },
    {
      auth: true,
      params: idParams,
      body: t.Object({ channel: optionalEnum(shareChannels) }),
    },
  )
  .get(
    "/contents/:id/comments",
    async ({ params: { id }, query, viewer, status }) => {
      const [found] = await db
        .select({ id: content.id })
        .from(content)
        .where(isPublished(id));
      if (!found) return status(404, errors.notFound);

      const limit = query.limit ?? 20;
      const cursor = decodeCursor(query.cursor);
      const rows = await selectComments()
        .where(
          and(
            eq(comment.contentId, id),
            isNull(comment.parentId),
            query.itemId ? eq(comment.itemId, query.itemId) : undefined,
            or(eq(comment.status, "visible"), gt(comment.replyCount, 0)),
            cursor
              ? sql`(${comment.createdAt}, ${comment.id}) < (${cursor.createdAt}, ${cursor.id})`
              : undefined,
          ),
        )
        .orderBy(desc(comment.createdAt), desc(comment.id))
        .limit(limit + 1);
      const { items, nextCursor } = page(rows, limit, (row) => row);

      // First few replies of each thread, in one query.
      const threadIds = items
        .filter((row) => row.replyCount > 0)
        .map((row) => row.id);
      const replies = new Map<string, CommentRow[]>();
      if (threadIds.length) {
        const ranked = db
          .select({
            id: comment.id,
            rank: sql<number>`row_number() over (partition by ${comment.parentId} order by ${comment.createdAt}, ${comment.id})`.as(
              "rank",
            ),
          })
          .from(comment)
          .where(
            and(
              inArray(comment.parentId, threadIds),
              eq(comment.status, "visible"),
            ),
          )
          .as("ranked");
        const rows = await selectComments()
          .innerJoin(ranked, eq(ranked.id, comment.id))
          .where(lte(ranked.rank, REPLY_PREVIEW))
          .orderBy(asc(comment.createdAt), asc(comment.id));
        for (const row of rows) {
          const thread = replies.get(row.parentId!) ?? [];
          thread.push(row);
          replies.set(row.parentId!, thread);
        }
      }

      const show = present(viewer?.id);
      return {
        items: items.map((row) => ({
          ...show(row),
          replies: (replies.get(row.id) ?? []).map(show),
        })),
        nextCursor,
      };
    },
    {
      viewer: true,
      params: idParams,
      query: t.Object({ itemId: t.Optional(t.String()), ...cursorQuery }),
    },
  )
  .get(
    "/comments/:id/replies",
    async ({ params: { id }, query, viewer, status }) => {
      const [thread] = await db
        .select({ id: comment.id })
        .from(comment)
        .innerJoin(content, eq(content.id, comment.contentId))
        .where(
          and(
            eq(comment.id, id),
            isNull(comment.parentId),
            eq(content.status, "published"),
          ),
        );
      if (!thread) return status(404, errors.commentNotFound);

      const limit = query.limit ?? 20;
      const cursor = decodeCursor(query.cursor);
      const rows = await selectComments()
        .where(
          and(
            eq(comment.parentId, id),
            eq(comment.status, "visible"),
            cursor
              ? sql`(${comment.createdAt}, ${comment.id}) > (${cursor.createdAt}, ${cursor.id})`
              : undefined,
          ),
        )
        .orderBy(asc(comment.createdAt), asc(comment.id))
        .limit(limit + 1);
      const { items, nextCursor } = page(rows, limit, (row) => row);
      return { items: items.map(present(viewer?.id)), nextCursor };
    },
    { viewer: true, params: idParams, query: t.Object(cursorQuery) },
  )
  .post(
    "/contents/:id/comments",
    async ({ params: { id }, body, user: author, status }) => {
      if (author.isAnonymous) return status(403, errors.anonymous);
      if (!(await allow(env.COMMENT_LIMITER, author.id)))
        return status(429, errors.tooMany);
      const text = body.body.trim();
      if (!text) return status(400, errors.emptyBody);

      // Replies are flattened onto the top-level comment; replying to a reply names its author.
      let parentId: string | null = null;
      let replyToUserId: string | null = null;
      if (body.parentId) {
        const [parent] = await db
          .select({
            id: comment.id,
            parentId: comment.parentId,
            userId: comment.userId,
          })
          .from(comment)
          .where(
            and(
              eq(comment.id, body.parentId),
              eq(comment.contentId, id),
              eq(comment.status, "visible"),
            ),
          );
        if (!parent) return status(404, errors.commentNotFound);
        parentId = parent.parentId ?? parent.id;
        replyToUserId = parent.parentId ? parent.userId : null;
      }

      const itemMatches = (itemId: string) =>
        exists(
          db
            .select({ one: sql`1` })
            .from(contentItem)
            .where(
              and(eq(contentItem.id, itemId), eq(contentItem.contentId, id)),
            ),
        );
      // Re-checked inside the INSERT so a concurrent unpublish/delete can't slip in between.
      const guard = and(
        isPublished(id),
        body.parentId
          ? exists(
              db
                .select({ one: sql`1` })
                .from(comment)
                .where(
                  and(
                    eq(comment.id, body.parentId),
                    eq(comment.status, "visible"),
                  ),
                ),
            )
          : undefined,
        body.itemId ? itemMatches(body.itemId) : undefined,
      );
      const newId = crypto.randomUUID();
      const now = Date.now();
      const inserted = await db
        .insert(comment)
        .select(
          db
            .select({
              id: sql<string>`${newId}`.as("id"),
              contentId: content.id,
              itemId: sql<string | null>`${body.itemId ?? null}`.as("item_id"),
              userId: sql<string>`${author.id}`.as("user_id"),
              parentId: sql<string | null>`${parentId}`.as("parent_id"),
              replyToUserId: sql<string | null>`${replyToUserId}`.as(
                "reply_to_user_id",
              ),
              body: sql<string>`${text}`.as("body"),
              status: sql<CommentStatus>`'visible'`.as("status"),
              replyCount: sql<number>`0`.as("reply_count"),
              createdAt: sql<Date>`${now}`.as("created_at"),
              updatedAt: sql<Date>`${now}`.as("updated_at"),
            })
            .from(content)
            .where(guard),
        )
        .returning({ id: comment.id });
      if (inserted.length) {
        const [row] = await selectComments().where(eq(comment.id, newId));
        return present(author.id)(row!);
      }

      // The guard failed: report which condition.
      const [published, item] = await db.batch([
        db.select({ id: content.id }).from(content).where(isPublished(id)),
        db
          .select({ id: contentItem.id })
          .from(contentItem)
          .where(
            and(
              eq(contentItem.id, body.itemId ?? ""),
              eq(contentItem.contentId, id),
            ),
          ),
      ]);
      if (!published.length) return status(404, errors.notFound);
      if (body.itemId && !item.length) return status(404, errors.itemNotFound);
      return status(404, errors.commentNotFound);
    },
    {
      auth: true,
      params: idParams,
      body: t.Object({
        body: t.String({ minLength: 1, maxLength: 1000 }),
        parentId: t.Optional(t.String()),
        itemId: t.Optional(t.String()),
      }),
    },
  )
  // Authors soft-delete their own comments; replies stay attached to the placeholder.
  .delete(
    "/comments/:id",
    async ({ params: { id }, user, status }) => {
      const [row] = await db
        .update(comment)
        .set({ status: "deleted", updatedAt: new Date() })
        .where(
          and(
            eq(comment.id, id),
            eq(comment.userId, user.id),
            ne(comment.status, "deleted"),
          ),
        )
        .returning({ id: comment.id });
      return row ?? status(404, errors.commentNotFound);
    },
    { auth: true, params: idParams },
  )
  .get(
    "/me/favorites",
    async ({ query, user }) => {
      const limit = query.limit ?? 20;
      const cursor = decodeCursor(query.cursor);
      const rows = await db
        .select({
          id: content.id,
          type: content.type,
          title: content.title,
          author: content.author,
          coverKey: content.coverKey,
          format: content.format,
          favoritedAt: contentFavorite.createdAt,
        })
        .from(contentFavorite)
        .innerJoin(content, eq(content.id, contentFavorite.contentId))
        .where(
          and(
            eq(contentFavorite.userId, user.id),
            eq(content.status, "published"),
            query.type ? eq(content.type, query.type) : undefined,
            cursor
              ? sql`(${contentFavorite.createdAt}, ${contentFavorite.contentId}) < (${cursor.createdAt}, ${cursor.id})`
              : undefined,
          ),
        )
        .orderBy(
          desc(contentFavorite.createdAt),
          desc(contentFavorite.contentId),
        )
        .limit(limit + 1);
      return page(rows, limit, (row) => ({
        createdAt: row.favoritedAt,
        id: row.id,
      }));
    },
    {
      auth: true,
      query: t.Object({ type: optionalEnum(contentTypes), ...cursorQuery }),
    },
  );
