import { and, desc, eq, gt, sql } from "drizzle-orm";
import { betterAuthInstance } from "../auth";
import { db } from "../db";
import {
  membershipGrant,
  membershipLevel,
  userMembership,
  type GrantSource,
} from "../db/schema";

export const DAY_MS = 86_400_000;

// JSON, not text: Eden parses chunked text/* responses as streams, hiding the message.
export const membershipErrors = {
  levelNotFound: { message: "会员等级不存在" },
  rankTaken: { message: "该等级序号已被使用" },
  defaultLevel: { message: "默认等级（序号 0）不能删除或修改序号" },
  levelInUse: {
    message: "该等级仍被内容、套餐、兑换码或会员使用，请先解除关联或改为停用",
  },
  planNotFound: { message: "套餐不存在" },
  codeInvalid: { message: "兑换码无效、已使用或已过期" },
  anonymous: { message: "请先注册或登录后再开通会员" },
  userNotFound: { message: "用户不存在" },
  required: { message: "开通会员后即可观看" },
} as const;

export const levelSummary = {
  id: membershipLevel.id,
  name: membershipLevel.name,
  rank: membershipLevel.rank,
  color: membershipLevel.color,
};

/** Unexpired memberships, highest rank first. */
export function activeMemberships(userId: string) {
  return db
    .select({ ...levelSummary, expiresAt: userMembership.expiresAt })
    .from(userMembership)
    .innerJoin(membershipLevel, eq(membershipLevel.id, userMembership.levelId))
    .where(
      and(
        eq(userMembership.userId, userId),
        gt(userMembership.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(membershipLevel.rank));
}

/** Highest unexpired rank; 0 (the default level) for guests and non-members. */
export async function viewerRank(userId: string | null | undefined) {
  if (!userId) return 0;
  const row = await db.get<{ rank: number | null }>(sql`
    select max(${membershipLevel.rank}) as rank from ${userMembership}
    inner join ${membershipLevel} on ${membershipLevel.id} = ${userMembership.levelId}
    where ${userMembership.userId} = ${userId} and ${userMembership.expiresAt} > ${Date.now()}`);
  return Math.max(row?.rank ?? 0, 0);
}

export async function rankFromHeaders(headers: Headers) {
  const session = await betterAuthInstance.api.getSession({ headers });
  return viewerRank(session?.user.id);
}

type Grant = {
  userId: string;
  levelId: string;
  days: number;
  source: GrantSource;
  refId?: string | null;
  operatorId?: string | null;
  note?: string | null;
};

/** Adds `days` to a level, counting from now if it has lapsed, and records the grant. Returns the new expiry. */
export async function extendMembership(grant: Grant) {
  const now = Date.now();
  const added = grant.days * DAY_MS;
  const [row] = await db
    .insert(userMembership)
    .values({
      userId: grant.userId,
      levelId: grant.levelId,
      expiresAt: new Date(now + added),
    })
    .onConflictDoUpdate({
      target: [userMembership.userId, userMembership.levelId],
      set: {
        expiresAt: sql`max(${userMembership.expiresAt}, ${now}) + ${added}`,
        updatedAt: new Date(now),
      },
    })
    .returning({ expiresAt: userMembership.expiresAt });
  await recordGrant(grant, row!.expiresAt);
  return row!.expiresAt;
}

/** Ends a level immediately. Returns false if the user never had it. */
export async function revokeMembership(
  grant: Omit<Grant, "days" | "source" | "refId">,
) {
  const now = new Date();
  const [row] = await db
    .update(userMembership)
    .set({ expiresAt: now, updatedAt: now })
    .where(
      and(
        eq(userMembership.userId, grant.userId),
        eq(userMembership.levelId, grant.levelId),
      ),
    )
    .returning({ expiresAt: userMembership.expiresAt });
  if (!row) return false;
  await recordGrant({ ...grant, days: 0, source: "revoke" }, now);
  return true;
}

const recordGrant = (grant: Grant, expiresAt: Date) =>
  db.insert(membershipGrant).values({
    id: crypto.randomUUID(),
    userId: grant.userId,
    levelId: grant.levelId,
    days: grant.days,
    source: grant.source,
    refId: grant.refId ?? null,
    operatorId: grant.operatorId ?? null,
    note: grant.note ?? null,
    expiresAt,
  });

// Raw, fully qualified SQL: drizzle renders columns unqualified in single-table selects,
// which inside these subqueries would bind to the inner table.
// Rank required by a content's level; null when the content is free.
export const requiredRankField = sql<
  number | null
>`(select "membership_level"."rank" from "membership_level"
  where "membership_level"."id" = "content"."level_id")`.as("required_rank");

// 1-based position of an episode/chapter in its content's play order (sort, then id).
export const itemPositionField =
  sql<number>`(select count(*) from "content_item" as "sibling"
  where "sibling"."content_id" = "content_item"."content_id"
  and ("sibling"."sort" < "content_item"."sort"
    or ("sibling"."sort" = "content_item"."sort" and "sibling"."id" <= "content_item"."id")))`.as(
    "position",
  );

export type AccessRule = {
  requiredRank: number | null;
  freeItemCount: number;
};

/** `free`: open to everyone; `locked`: this viewer's level is too low. */
export function itemAccess(rule: AccessRule, position: number, rank: number) {
  const required = rule.requiredRank ?? 0;
  const free = required <= 0 || position <= rule.freeItemCount;
  return { free, locked: !free && rank < required };
}
