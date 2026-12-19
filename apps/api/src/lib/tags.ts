import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import { db } from "../db";
import { contentTag, tag, type ContentType } from "../db/schema";

export const normalizeTagNames = (names: string[]) => [
  ...new Set(names.map((name) => name.trim()).filter(Boolean)),
];

export async function nextTagSort(type: ContentType) {
  const [row] = await db
    .select({ value: max(tag.sort) })
    .from(tag)
    .where(eq(tag.type, type));
  return (row?.value ?? 0) + 1;
}

/** Tag names per content id, ordered like the tag list. */
export async function tagNamesByContent(contentIds: string[]) {
  const result = new Map<string, string[]>(contentIds.map((id) => [id, []]));
  if (!contentIds.length) return result;
  const rows = await db
    .select({ contentId: contentTag.contentId, name: tag.name })
    .from(contentTag)
    .innerJoin(tag, eq(tag.id, contentTag.tagId))
    .where(inArray(contentTag.contentId, contentIds))
    .orderBy(asc(tag.sort), asc(tag.name));
  for (const row of rows) result.get(row.contentId)?.push(row.name);
  return result;
}

export async function withTags<T extends { id: string }>(rows: T[]) {
  const tags = await tagNamesByContent(rows.map((row) => row.id));
  return rows.map((row) => ({ ...row, tags: tags.get(row.id) ?? [] }));
}

/**
 * Statements that replace a content's tags by name, creating unknown names as new tags of `type`.
 * Returned for use in a `db.batch` so they apply atomically with the content write.
 */
export async function replaceContentTags(
  contentId: string,
  type: ContentType,
  names: string[],
) {
  const unique = normalizeTagNames(names);
  const clear = db
    .delete(contentTag)
    .where(eq(contentTag.contentId, contentId));
  if (!unique.length) return [clear] as const;
  let sort = await nextTagSort(type);
  return [
    db
      .insert(tag)
      .values(
        unique.map((name) => ({
          id: crypto.randomUUID(),
          type,
          name,
          sort: sort++,
        })),
      )
      .onConflictDoNothing(),
    clear,
    db.insert(contentTag).select(
      db
        .select({
          contentId: sql<string>`${contentId}`.as("content_id"),
          tagId: tag.id,
        })
        .from(tag)
        .where(and(eq(tag.type, type), inArray(tag.name, unique))),
    ),
  ] as const;
}
