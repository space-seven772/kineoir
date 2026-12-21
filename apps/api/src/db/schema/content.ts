// Content catalogue: videos, comics, novels and short dramas. Media files live in R2; rows only store object keys.
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { timestamps } from "./auth";
import { membershipLevel } from "./membership";

export const contentTypes = ["video", "comic", "novel", "drama"] as const;
export type ContentType = (typeof contentTypes)[number];

export const contentStatuses = ["draft", "published", "archived"] as const;
export type ContentStatus = (typeof contentStatuses)[number];

// Only videos choose a format: a series holds any number of episodes, a movie exactly one video.
export const videoFormats = ["series", "movie"] as const;
export type VideoFormat = (typeof videoFormats)[number];

export const content = sqliteTable(
  "content",
  {
    id: text("id").primaryKey(),
    type: text("type", { enum: contentTypes }).notNull(),
    title: text("title").notNull(),
    description: text("description"),
    author: text("author"),
    coverKey: text("cover_key"),
    format: text("format", { enum: videoFormats }),
    // Minimum membership level to watch/read; null = free for everyone.
    levelId: text("level_id").references(() => membershipLevel.id),
    // The first N episodes/chapters (by order) stay free when a level is required.
    freeItemCount: integer("free_item_count").notNull().default(0),
    status: text("status", { enum: contentStatuses })
      .notNull()
      .default("draft"),
    ...timestamps,
  },
  (table) => [
    index("content_type_status_idx").on(table.type, table.status),
    index("content_updated_at_idx").on(table.updatedAt),
  ],
);

// An episode (video/drama) or chapter (comic/novel).
// `sourceKey` is an R2 object key for video/drama/novel, and an R2 folder prefix holding the page images for comics.
export const contentItem = sqliteTable(
  "content_item",
  {
    id: text("id").primaryKey(),
    contentId: text("content_id")
      .notNull()
      .references(() => content.id, { onDelete: "cascade" }),
    sort: integer("sort").notNull(),
    title: text("title").notNull(),
    sourceKey: text("source_key").notNull(),
    // Episode still/thumbnail (video/drama); falls back to the content cover when empty.
    coverKey: text("cover_key"),
    // Public trial clip shown in place of a locked episode.
    previewKey: text("preview_key"),
    ...timestamps,
  },
  (table) => [
    index("content_item_content_sort_idx").on(table.contentId, table.sort),
  ],
);

// Tags are managed per content type; names are unique within a type.
export const tag = sqliteTable(
  "tag",
  {
    id: text("id").primaryKey(),
    type: text("type", { enum: contentTypes }).notNull(),
    name: text("name").notNull(),
    sort: integer("sort").notNull().default(0),
    ...timestamps,
  },
  (table) => [uniqueIndex("tag_type_name_idx").on(table.type, table.name)],
);

export const contentTag = sqliteTable(
  "content_tag",
  {
    contentId: text("content_id")
      .notNull()
      .references(() => content.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tag.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.contentId, table.tagId] }),
    index("content_tag_tag_idx").on(table.tagId),
  ],
);
