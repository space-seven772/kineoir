// User interactions with content: likes, favorites, shares and comments.
//
// The counters in `content_stats` and `comment.reply_count` are maintained by SQLite triggers
// (drizzle/0006_interaction_triggers.sql), so every write path — including FK cascades when a user or
// content is deleted — keeps them exact, atomically with the row change. drizzle-kit does not track
// triggers and drops them when it recreates a table; re-create them in the same migration if that happens.
import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { timestamps, user } from "./auth";
import { content, contentItem } from "./content";

const createdAt = integer("created_at", { mode: "timestamp_ms" })
  .notNull()
  .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`);

// One row per content, created by a trigger when the content is inserted.
export const contentStats = sqliteTable("content_stats", {
  contentId: text("content_id")
    .primaryKey()
    .references(() => content.id, { onDelete: "cascade" }),
  likeCount: integer("like_count").notNull().default(0),
  favoriteCount: integer("favorite_count").notNull().default(0),
  // Visible comments, replies included.
  commentCount: integer("comment_count").notNull().default(0),
  shareCount: integer("share_count").notNull().default(0),
});

export const contentLike = sqliteTable(
  "content_like",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contentId: text("content_id")
      .notNull()
      .references(() => content.id, { onDelete: "cascade" }),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.contentId] }),
    index("content_like_content_idx").on(table.contentId),
  ],
);

export const contentFavorite = sqliteTable(
  "content_favorite",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contentId: text("content_id")
      .notNull()
      .references(() => content.id, { onDelete: "cascade" }),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.contentId] }),
    index("content_favorite_content_idx").on(table.contentId),
    index("content_favorite_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
  ],
);

export const shareChannels = [
  "link",
  "wechat",
  "weibo",
  "qq",
  "other",
] as const;
export type ShareChannel = (typeof shareChannels)[number];

// Append-only share log; every row counts once. Rows outlive their user so the count never drops.
export const contentShare = sqliteTable(
  "content_share",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => content.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    channel: text("channel", { enum: shareChannels }).notNull(),
    createdAt,
  },
  (table) => [
    index("content_share_content_idx").on(table.contentId, table.channel),
  ],
);

// visible: shown; hidden: hidden by an admin; deleted: deleted by its author (kept so replies stay threaded).
export const commentStatuses = ["visible", "hidden", "deleted"] as const;
export type CommentStatus = (typeof commentStatuses)[number];

// Two-level threads: replies always point at a top-level `parentId`; `replyToUserId` names the user replied to.
export const comment = sqliteTable(
  "comment",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => content.id, { onDelete: "cascade" }),
    // Optional episode/chapter the comment was posted on.
    itemId: text("item_id").references(() => contentItem.id, {
      onDelete: "set null",
    }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnySQLiteColumn => comment.id, {
      onDelete: "cascade",
    }),
    replyToUserId: text("reply_to_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    body: text("body").notNull(),
    status: text("status", { enum: commentStatuses })
      .notNull()
      .default("visible"),
    // Visible replies.
    replyCount: integer("reply_count").notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index("comment_content_parent_created_idx").on(
      table.contentId,
      table.parentId,
      table.createdAt,
    ),
    index("comment_parent_created_idx").on(table.parentId, table.createdAt),
    index("comment_user_idx").on(table.userId),
    index("comment_created_idx").on(table.createdAt),
  ],
);
