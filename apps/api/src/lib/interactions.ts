import { eq, sql } from "drizzle-orm";
import { t } from "elysia";
import { db } from "../db";
import {
  comment,
  contentFavorite,
  contentLike,
  contentShare,
  contentStats,
} from "../db/schema";

// coalesce: safe under a LEFT JOIN even if a stats row were missing.
// Aliased: D1 batch results are keyed by column name, so expressions need unique names.
export const statsFields = {
  likeCount: sql<number>`coalesce(${contentStats.likeCount}, 0)`.as(
    "like_count",
  ),
  favoriteCount: sql<number>`coalesce(${contentStats.favoriteCount}, 0)`.as(
    "favorite_count",
  ),
  commentCount: sql<number>`coalesce(${contentStats.commentCount}, 0)`.as(
    "comment_count",
  ),
  shareCount: sql<number>`coalesce(${contentStats.shareCount}, 0)`.as(
    "share_count",
  ),
};

export const emptyStats = {
  likeCount: 0,
  favoriteCount: 0,
  commentCount: 0,
  shareCount: 0,
};

/**
 * Recomputes a content's counters from the source rows. Triggers keep them exact;
 * this is a repair tool (e.g. if a table was recreated without its triggers).
 */
export async function recountStats(contentId: string) {
  await db.batch([
    db.insert(contentStats).values({ contentId }).onConflictDoNothing(),
    db
      .update(contentStats)
      .set({
        likeCount: sql`(select count(*) from ${contentLike} where ${contentLike.contentId} = ${contentId})`,
        favoriteCount: sql`(select count(*) from ${contentFavorite} where ${contentFavorite.contentId} = ${contentId})`,
        commentCount: sql`(select count(*) from ${comment} where ${comment.contentId} = ${contentId} and ${comment.status} = 'visible')`,
        shareCount: sql`(select count(*) from ${contentShare} where ${contentShare.contentId} = ${contentId})`,
      })
      .where(eq(contentStats.contentId, contentId)),
    db
      .update(comment)
      .set({
        replyCount: sql`(select count(*) from "comment" as "r" where "r"."parent_id" = "comment"."id" and "r"."status" = 'visible')`,
      })
      .where(
        sql`${comment.contentId} = ${contentId} and ${comment.parentId} is null`,
      ),
  ]);
}

/**
 * Moves an anonymous user's likes, favorites and shares to the account they link to, before the
 * anonymous user is deleted. Duplicates are skipped; the triggers adjust the counters on both sides.
 */
export async function transferInteractions(
  fromUserId: string,
  toUserId: string,
) {
  const owner = sql<string>`${toUserId}`.as("user_id");
  await db.batch([
    db
      .insert(contentLike)
      .select(
        db
          .select({
            userId: owner,
            contentId: contentLike.contentId,
            createdAt: contentLike.createdAt,
          })
          .from(contentLike)
          .where(eq(contentLike.userId, fromUserId)),
      )
      .onConflictDoNothing(),
    db
      .insert(contentFavorite)
      .select(
        db
          .select({
            userId: owner,
            contentId: contentFavorite.contentId,
            createdAt: contentFavorite.createdAt,
          })
          .from(contentFavorite)
          .where(eq(contentFavorite.userId, fromUserId)),
      )
      .onConflictDoNothing(),
    db
      .update(contentShare)
      .set({ userId: toUserId })
      .where(eq(contentShare.userId, fromUserId)),
  ]);
}

// Keyset pagination cursor over (created_at, id): stable under concurrent inserts, unlike OFFSET.
export const cursorQuery = {
  cursor: t.Optional(t.String({ pattern: "^\\d+\\.[\\w-]+$" })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
};

export const encodeCursor = (row: { createdAt: Date; id: string }) =>
  `${row.createdAt.getTime()}.${row.id}`;

export function decodeCursor(cursor: string | undefined) {
  if (!cursor) return undefined;
  const dot = cursor.indexOf(".");
  return { createdAt: Number(cursor.slice(0, dot)), id: cursor.slice(dot + 1) };
}

/** Takes `limit` rows fetched with `limit + 1` and derives the next cursor. */
export function page<T>(
  rows: T[],
  limit: number,
  key: (row: T) => { createdAt: Date; id: string },
) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor: rows.length > limit && last ? encodeCursor(key(last)) : null,
  };
}

export async function allow(limiter: RateLimit, key: string) {
  const { success } = await limiter.limit({ key });
  return success;
}

// JSON, not text: Eden parses chunked text/* responses as streams, hiding the message.
export const errors = {
  tooMany: { message: "操作太频繁，请稍后再试" },
  notFound: { message: "内容不存在或未发布" },
  commentNotFound: { message: "评论不存在或已删除" },
  anonymous: { message: "请先注册或登录后再评论" },
  emptyBody: { message: "评论内容不能为空" },
  itemNotFound: { message: "剧集/章节不存在" },
} as const;
