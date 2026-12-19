// Content catalogue: videos, comics, novels and short dramas. Media files live in R2; rows only store object keys.
import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { timestamps } from "./auth";

export const contentTypes = ["video", "comic", "novel", "drama"] as const;
export type ContentType = (typeof contentTypes)[number];

export const contentStatuses = ["draft", "published", "archived"] as const;
export type ContentStatus = (typeof contentStatuses)[number];

export const content = sqliteTable(
  "content",
  {
    id: text("id").primaryKey(),
    type: text("type", { enum: contentTypes }).notNull(),
    title: text("title").notNull(),
    description: text("description"),
    author: text("author"),
    coverKey: text("cover_key"),
    tags: text("tags", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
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
    ...timestamps,
  },
  (table) => [index("content_item_content_sort_idx").on(table.contentId, table.sort)],
);
