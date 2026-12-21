// Membership: admin-configured levels compared by `rank`, sellable plans, per-user expiry and an audit trail.
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { timestamps, user } from "./auth";

// rank 0 is the built-in default level (everyone, including signed-out viewers); it is never granted or sold.
export const membershipLevel = sqliteTable("membership_level", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  rank: integer("rank").notNull().unique(),
  description: text("description"),
  // One benefit per line, shown on the membership page.
  benefits: text("benefits"),
  color: text("color"),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  ...timestamps,
});

export const membershipPlan = sqliteTable(
  "membership_plan",
  {
    id: text("id").primaryKey(),
    levelId: text("level_id")
      .notNull()
      .references(() => membershipLevel.id),
    name: text("name").notNull(),
    durationDays: integer("duration_days").notNull(),
    priceCents: integer("price_cents").notNull(),
    originalPriceCents: integer("original_price_cents"),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    sort: integer("sort").notNull().default(0),
    ...timestamps,
  },
  (table) => [index("membership_plan_level_idx").on(table.levelId)],
);

// Levels run in parallel: the effective level is the highest-ranked one not yet expired.
export const userMembership = sqliteTable(
  "user_membership",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    levelId: text("level_id")
      .notNull()
      .references(() => membershipLevel.id),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.levelId] }),
    index("user_membership_level_idx").on(table.levelId),
  ],
);

export const grantSources = ["admin", "redeem", "revoke", "order"] as const;
export type GrantSource = (typeof grantSources)[number];

export const membershipGrant = sqliteTable(
  "membership_grant",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    levelId: text("level_id")
      .notNull()
      .references(() => membershipLevel.id),
    days: integer("days").notNull(),
    source: text("source", { enum: grantSources }).notNull(),
    // Redeem code or order id.
    refId: text("ref_id"),
    operatorId: text("operator_id"),
    note: text("note"),
    // Expiry of the level after this grant.
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ...timestamps,
  },
  (table) => [
    index("membership_grant_user_idx").on(table.userId, table.createdAt),
  ],
);

// Level and days are copied from the plan at generation time, so later plan edits don't change issued codes.
export const redeemCode = sqliteTable(
  "redeem_code",
  {
    code: text("code").primaryKey(),
    planId: text("plan_id").references(() => membershipPlan.id, {
      onDelete: "set null",
    }),
    levelId: text("level_id")
      .notNull()
      .references(() => membershipLevel.id),
    days: integer("days").notNull(),
    batch: text("batch").notNull(),
    usedBy: text("used_by").references(() => user.id, {
      onDelete: "set null",
    }),
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  (table) => [
    index("redeem_code_batch_idx").on(table.batch),
    index("redeem_code_level_idx").on(table.levelId),
  ],
);
