// Admin: membership levels, plans, per-user grants and redeem codes.
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  like,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { db } from "../../db";
import {
  content,
  membershipGrant,
  membershipLevel,
  membershipPlan,
  redeemCode,
  user,
  userMembership,
} from "../../db/schema";
import {
  extendMembership,
  levelSummary,
  membershipErrors,
  revokeMembership,
} from "../../lib/membership";
import { optionalEnum } from "../../lib/validation";

// D1 caps bound parameters per statement at 100; each code row binds 6.
const INSERT_CHUNK = 15;
// Unambiguous characters (no 0/O, 1/I/L): 32 symbols, so 16 characters carry 80 random bits.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

const errors = {
  ...membershipErrors,
  defaultNotSellable: { message: "默认等级无需开通，不能用于套餐或兑换码" },
  codeUsed: { message: "兑换码已被使用，不能删除" },
  anonymousUser: { message: "游客账号不能开通会员" },
} as const;

function generateCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(
    bytes,
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length],
  ).join("");
}

const idParams = t.Object({ id: t.String() });

const levelFields = {
  name: t.String({ minLength: 1, maxLength: 30 }),
  description: t.Optional(t.Nullable(t.String({ maxLength: 500 }))),
  benefits: t.Optional(t.Nullable(t.String({ maxLength: 2000 }))),
  color: t.Optional(t.Nullable(t.String({ maxLength: 20 }))),
  enabled: t.Optional(t.Boolean()),
};

const planFields = {
  levelId: t.String(),
  name: t.String({ minLength: 1, maxLength: 30 }),
  durationDays: t.Integer({ minimum: 1, maximum: 36_500 }),
  priceCents: t.Integer({ minimum: 0 }),
  originalPriceCents: t.Optional(t.Nullable(t.Integer({ minimum: 0 }))),
  enabled: t.Optional(t.Boolean()),
  sort: t.Optional(t.Integer()),
};

async function findLevel(id: string) {
  const [row] = await db
    .select()
    .from(membershipLevel)
    .where(eq(membershipLevel.id, id));
  return row;
}

async function rankTaken(rank: number, exceptId?: string) {
  const [row] = await db
    .select({ id: membershipLevel.id })
    .from(membershipLevel)
    .where(
      and(
        eq(membershipLevel.rank, rank),
        exceptId ? ne(membershipLevel.id, exceptId) : undefined,
      ),
    );
  return Boolean(row);
}

/** Null when the level exists and can be sold or granted; otherwise the error to return. */
async function sellableLevelError(levelId: string) {
  const level = await findLevel(levelId);
  if (!level) return errors.levelNotFound;
  if (level.rank <= 0) return errors.defaultNotSellable;
  return null;
}

const levelUsage = {
  planCount: sql<number>`(select count(*) from "membership_plan" where "membership_plan"."level_id" = "membership_level"."id")`,
  contentCount: sql<number>`(select count(*) from "content" where "content"."level_id" = "membership_level"."id")`,
  memberCount: sql<number>`(select count(*) from "user_membership" where "user_membership"."level_id" = "membership_level"."id"
    and "user_membership"."expires_at" > cast(unixepoch('subsecond') * 1000 as integer))`,
};

async function levelInUse(id: string) {
  const row = await db.get<{ used: number }>(sql`select exists(
    select 1 from ${content} where ${content.levelId} = ${id}
    union all select 1 from ${membershipPlan} where ${membershipPlan.levelId} = ${id}
    union all select 1 from ${redeemCode} where ${redeemCode.levelId} = ${id}
    union all select 1 from ${userMembership} where ${userMembership.levelId} = ${id}
    union all select 1 from ${membershipGrant} where ${membershipGrant.levelId} = ${id}
  ) as used`);
  return Boolean(row?.used);
}

function withoutUserId<T extends { userId: string }>(
  row: T,
): Omit<T, "userId"> {
  const rest: Omit<T, "userId"> & { userId?: string } = { ...row };
  delete rest.userId;
  return rest;
}

// Every membership row (expired ones too) for the given users, highest rank first.
async function membershipsOf(userIds: string[]) {
  if (!userIds.length) return [];
  return db
    .select({
      userId: userMembership.userId,
      ...levelSummary,
      expiresAt: userMembership.expiresAt,
    })
    .from(userMembership)
    .innerJoin(membershipLevel, eq(membershipLevel.id, userMembership.levelId))
    .where(inArray(userMembership.userId, userIds))
    .orderBy(desc(membershipLevel.rank));
}

const codeStatuses = ["unused", "used", "expired"] as const;

export const membershipAdmin = new Elysia({
  name: "module.membership-admin",
  prefix: "/admin/membership",
})
  .use(auth)
  .guard({ admin: true })
  // ---- Levels ----
  .get("/levels", () =>
    db
      .select({ ...getTableColumns(membershipLevel), ...levelUsage })
      .from(membershipLevel)
      .orderBy(asc(membershipLevel.rank)),
  )
  .post(
    "/levels",
    async ({ body, status }) => {
      if (await rankTaken(body.rank)) return status(409, errors.rankTaken);
      const [row] = await db
        .insert(membershipLevel)
        .values({ id: crypto.randomUUID(), ...body })
        .returning();
      return row!;
    },
    {
      body: t.Object({
        ...levelFields,
        rank: t.Integer({ minimum: 1, maximum: 10_000 }),
      }),
    },
  )
  .patch(
    "/levels/:id",
    async ({ params: { id }, body, status }) => {
      const existing = await findLevel(id);
      if (!existing) return status(404, errors.levelNotFound);
      if (
        body.rank !== undefined &&
        body.rank !== existing.rank &&
        (existing.rank === 0 || body.rank === 0)
      )
        return status(400, errors.defaultLevel);
      if (body.rank !== undefined && (await rankTaken(body.rank, id)))
        return status(409, errors.rankTaken);
      const [row] = await db
        .update(membershipLevel)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(membershipLevel.id, id))
        .returning();
      return row!;
    },
    {
      params: idParams,
      body: t.Partial(
        t.Object({
          ...levelFields,
          rank: t.Integer({ minimum: 0, maximum: 10_000 }),
        }),
      ),
    },
  )
  .delete(
    "/levels/:id",
    async ({ params: { id }, status }) => {
      const existing = await findLevel(id);
      if (!existing) return status(404, errors.levelNotFound);
      if (existing.rank === 0) return status(400, errors.defaultLevel);
      if (await levelInUse(id)) return status(409, errors.levelInUse);
      await db.delete(membershipLevel).where(eq(membershipLevel.id, id));
      return { id };
    },
    { params: idParams },
  )
  // ---- Plans ----
  .get("/plans", () =>
    db
      .select({
        ...getTableColumns(membershipPlan),
        level: levelSummary,
      })
      .from(membershipPlan)
      .innerJoin(
        membershipLevel,
        eq(membershipLevel.id, membershipPlan.levelId),
      )
      .orderBy(
        asc(membershipLevel.rank),
        asc(membershipPlan.sort),
        asc(membershipPlan.durationDays),
      ),
  )
  .post(
    "/plans",
    async ({ body, status }) => {
      const error = await sellableLevelError(body.levelId);
      if (error) return status(400, error);
      const [row] = await db
        .insert(membershipPlan)
        .values({ id: crypto.randomUUID(), ...body })
        .returning();
      return row!;
    },
    { body: t.Object(planFields) },
  )
  .patch(
    "/plans/:id",
    async ({ params: { id }, body, status }) => {
      if (body.levelId) {
        const error = await sellableLevelError(body.levelId);
        if (error) return status(400, error);
      }
      const [row] = await db
        .update(membershipPlan)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(membershipPlan.id, id))
        .returning();
      return row ?? status(404, errors.planNotFound);
    },
    { params: idParams, body: t.Partial(t.Object(planFields)) },
  )
  .delete(
    "/plans/:id",
    async ({ params: { id }, status }) => {
      // Issued codes keep their copied level/days; only the plan link is cleared.
      const [, deleted] = await db.batch([
        db
          .update(redeemCode)
          .set({ planId: null })
          .where(eq(redeemCode.planId, id)),
        db.delete(membershipPlan).where(eq(membershipPlan.id, id)).returning(),
      ]);
      return deleted.length ? { id } : status(404, errors.planNotFound);
    },
    { params: idParams },
  )
  // ---- Users ----
  // Registered users matching `q` (email or name). `members`: only users with an unexpired membership.
  .get(
    "/users",
    async ({ query }) => {
      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 20;
      const where = and(
        or(isNull(user.isAnonymous), eq(user.isAnonymous, false)),
        query.q
          ? or(
              like(user.email, `%${query.q}%`),
              like(user.name, `%${query.q}%`),
            )
          : undefined,
        query.members
          ? exists(
              db
                .select({ one: sql`1` })
                .from(userMembership)
                .where(
                  and(
                    eq(userMembership.userId, user.id),
                    gt(userMembership.expiresAt, new Date()),
                  ),
                ),
            )
          : undefined,
      );
      const [items, [total]] = await Promise.all([
        db
          .select({
            id: user.id,
            name: user.name,
            email: user.email,
            image: user.image,
            createdAt: user.createdAt,
          })
          .from(user)
          .where(where)
          .orderBy(desc(user.createdAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ value: count() }).from(user).where(where),
      ]);
      const memberships = await membershipsOf(items.map((item) => item.id));
      return {
        items: items.map((item) => ({
          ...item,
          memberships: memberships
            .filter((row) => row.userId === item.id)
            .map(withoutUserId),
        })),
        total: total?.value ?? 0,
        page,
        pageSize,
      };
    },
    {
      query: t.Object({
        q: t.Optional(t.String({ maxLength: 100 })),
        members: t.Optional(t.BooleanString()),
        page: t.Optional(t.Numeric({ minimum: 1 })),
        pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
      }),
    },
  )
  .get(
    "/users/:id",
    async ({ params: { id }, status }) => {
      const [found] = await db
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          isAnonymous: user.isAnonymous,
          createdAt: user.createdAt,
        })
        .from(user)
        .where(eq(user.id, id));
      if (!found) return status(404, errors.userNotFound);
      const [memberships, grants] = await Promise.all([
        membershipsOf([id]),
        db
          .select({
            id: membershipGrant.id,
            days: membershipGrant.days,
            source: membershipGrant.source,
            refId: membershipGrant.refId,
            note: membershipGrant.note,
            expiresAt: membershipGrant.expiresAt,
            createdAt: membershipGrant.createdAt,
            level: levelSummary,
            operator: sql<
              string | null
            >`(select "email" from "user" as "operator" where "operator"."id" = ${membershipGrant.operatorId})`.as(
              "operator_email",
            ),
          })
          .from(membershipGrant)
          .innerJoin(
            membershipLevel,
            eq(membershipLevel.id, membershipGrant.levelId),
          )
          .where(eq(membershipGrant.userId, id))
          .orderBy(desc(membershipGrant.createdAt))
          .limit(100),
      ]);
      return {
        ...found,
        memberships: memberships.map(withoutUserId),
        grants,
      };
    },
    { params: idParams },
  )
  .post(
    "/users/:id/grants",
    async ({ params: { id }, body, user: operator, status }) => {
      const [target] = await db
        .select({ isAnonymous: user.isAnonymous })
        .from(user)
        .where(eq(user.id, id));
      if (!target) return status(404, errors.userNotFound);
      if (target.isAnonymous) return status(400, errors.anonymousUser);
      const error = await sellableLevelError(body.levelId);
      if (error) return status(400, error);
      const expiresAt = await extendMembership({
        userId: id,
        levelId: body.levelId,
        days: body.days,
        source: "admin",
        operatorId: operator.id,
        note: body.note,
      });
      return { levelId: body.levelId, expiresAt };
    },
    {
      params: idParams,
      body: t.Object({
        levelId: t.String(),
        days: t.Integer({ minimum: 1, maximum: 36_500 }),
        note: t.Optional(t.Nullable(t.String({ maxLength: 200 }))),
      }),
    },
  )
  .post(
    "/users/:id/revoke",
    async ({ params: { id }, body, user: operator, status }) => {
      const revoked = await revokeMembership({
        userId: id,
        levelId: body.levelId,
        operatorId: operator.id,
        note: body.note,
      });
      return revoked
        ? { levelId: body.levelId }
        : status(404, { message: "该用户没有此等级的会员" });
    },
    {
      params: idParams,
      body: t.Object({
        levelId: t.String(),
        note: t.Optional(t.Nullable(t.String({ maxLength: 200 }))),
      }),
    },
  )
  // ---- Redeem codes ----
  .get("/codes/batches", () =>
    db
      .select({
        batch: redeemCode.batch,
        total: count(),
        used: count(redeemCode.usedBy),
        createdAt: sql<number>`min(${redeemCode.createdAt})`.mapWith(
          (value: number) => new Date(value),
        ),
      })
      .from(redeemCode)
      .groupBy(redeemCode.batch)
      .orderBy(desc(sql`min(${redeemCode.createdAt})`)),
  )
  .get(
    "/codes",
    async ({ query }) => {
      const page = query.page ?? 1;
      const pageSize = query.pageSize ?? 50;
      const now = new Date();
      const where = and(
        query.batch ? eq(redeemCode.batch, query.batch) : undefined,
        query.q
          ? like(redeemCode.code, `%${query.q.toUpperCase()}%`)
          : undefined,
        query.status === "used" ? isNotNull(redeemCode.usedBy) : undefined,
        query.status === "unused"
          ? and(
              isNull(redeemCode.usedBy),
              or(isNull(redeemCode.expiresAt), gt(redeemCode.expiresAt, now)),
            )
          : undefined,
        query.status === "expired"
          ? and(isNull(redeemCode.usedBy), lte(redeemCode.expiresAt, now))
          : undefined,
      );
      const [items, [total]] = await Promise.all([
        db
          .select({
            code: redeemCode.code,
            batch: redeemCode.batch,
            days: redeemCode.days,
            planId: redeemCode.planId,
            usedAt: redeemCode.usedAt,
            expiresAt: redeemCode.expiresAt,
            createdAt: redeemCode.createdAt,
            level: levelSummary,
            usedBy: sql<
              string | null
            >`(select "email" from "user" where "user"."id" = ${redeemCode.usedBy})`.as(
              "used_by_email",
            ),
          })
          .from(redeemCode)
          .innerJoin(
            membershipLevel,
            eq(membershipLevel.id, redeemCode.levelId),
          )
          .where(where)
          .orderBy(desc(redeemCode.createdAt), asc(redeemCode.code))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.select({ value: count() }).from(redeemCode).where(where),
      ]);
      return { items, total: total?.value ?? 0, page, pageSize };
    },
    {
      query: t.Object({
        batch: t.Optional(t.String()),
        q: t.Optional(t.String({ maxLength: 32 })),
        status: optionalEnum(codeStatuses),
        page: t.Optional(t.Numeric({ minimum: 1 })),
        pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 1000 })),
      }),
    },
  )
  // Generates `count` codes worth one plan's level and duration (copied, so later plan edits don't apply).
  .post(
    "/codes",
    async ({ body, status }) => {
      const [plan] = await db
        .select()
        .from(membershipPlan)
        .where(eq(membershipPlan.id, body.planId));
      if (!plan) return status(400, errors.planNotFound);
      const error = await sellableLevelError(plan.levelId);
      if (error) return status(400, error);
      const batch = body.batch.trim();
      const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
      const codes = Array.from(
        new Set(Array.from({ length: body.count }, generateCode)),
      );
      const values = codes.map((code) => ({
        code,
        planId: plan.id,
        levelId: plan.levelId,
        days: plan.durationDays,
        batch,
        expiresAt,
      }));
      const inserts = [];
      for (let i = 0; i < values.length; i += INSERT_CHUNK)
        inserts.push(
          db.insert(redeemCode).values(values.slice(i, i + INSERT_CHUNK)),
        );
      const [first, ...rest] = inserts;
      await db.batch([first!, ...rest]);
      return { batch, codes };
    },
    {
      body: t.Object({
        planId: t.String(),
        count: t.Integer({ minimum: 1, maximum: 1000 }),
        batch: t.String({ minLength: 1, maxLength: 50 }),
        // Epoch milliseconds; omitted/null = never expires.
        expiresAt: t.Optional(t.Nullable(t.Integer({ minimum: 0 }))),
      }),
    },
  )
  .delete(
    "/codes/:code",
    async ({ params: { code }, status }) => {
      const [row] = await db
        .select({ usedBy: redeemCode.usedBy })
        .from(redeemCode)
        .where(eq(redeemCode.code, code));
      if (!row) return status(404, errors.codeInvalid);
      if (row.usedBy) return status(409, errors.codeUsed);
      await db.delete(redeemCode).where(eq(redeemCode.code, code));
      return { code };
    },
    { params: t.Object({ code: t.String() }) },
  );
