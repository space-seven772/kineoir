// Viewer-facing membership: levels and plans on sale, the signed-in user's status, and redeem codes.
import { env } from "cloudflare:workers";
import { and, asc, eq, gt, isNull, or } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { auth } from "../../auth/mount";
import { db } from "../../db";
import { membershipLevel, membershipPlan, redeemCode } from "../../db/schema";
import { allow, errors } from "../../lib/interactions";
import {
  activeMemberships,
  extendMembership,
  membershipErrors,
} from "../../lib/membership";

export const splitBenefits = (benefits: string | null) =>
  (benefits ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

// Codes are stored as 16 upper-case characters; users may type them grouped with dashes/spaces or in lower case.
export const normalizeCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const membership = new Elysia({
  name: "module.membership",
  prefix: "/membership",
})
  .use(auth)
  // Enabled levels (rank ascending, the default level first) with the plans on sale.
  .get("/levels", async () => {
    const [levels, plans] = await Promise.all([
      db
        .select()
        .from(membershipLevel)
        .where(eq(membershipLevel.enabled, true))
        .orderBy(asc(membershipLevel.rank)),
      db
        .select({
          id: membershipPlan.id,
          levelId: membershipPlan.levelId,
          name: membershipPlan.name,
          durationDays: membershipPlan.durationDays,
          priceCents: membershipPlan.priceCents,
          originalPriceCents: membershipPlan.originalPriceCents,
        })
        .from(membershipPlan)
        .where(eq(membershipPlan.enabled, true))
        .orderBy(asc(membershipPlan.sort), asc(membershipPlan.durationDays)),
    ]);
    return levels.map((level) => ({
      id: level.id,
      name: level.name,
      rank: level.rank,
      description: level.description,
      color: level.color,
      benefits: splitBenefits(level.benefits),
      plans: plans.filter((plan) => plan.levelId === level.id),
    }));
  })
  // `level` is the highest unexpired membership, or null for the default level.
  .get(
    "/me",
    async ({ user }) => {
      const memberships = await activeMemberships(user.id);
      return {
        rank: memberships[0]?.rank ?? 0,
        level: memberships[0] ?? null,
        memberships,
      };
    },
    { auth: true },
  )
  .post(
    "/redeem",
    async ({ user, body, status }) => {
      if (user.isAnonymous) return status(403, membershipErrors.anonymous);
      if (!(await allow(env.INTERACTION_LIMITER, `redeem:${user.id}`)))
        return status(429, errors.tooMany);
      const now = new Date();
      // Claimed in one conditional update, so a code can only ever be used once.
      const [claimed] = await db
        .update(redeemCode)
        .set({ usedBy: user.id, usedAt: now, updatedAt: now })
        .where(
          and(
            eq(redeemCode.code, normalizeCode(body.code)),
            isNull(redeemCode.usedBy),
            or(isNull(redeemCode.expiresAt), gt(redeemCode.expiresAt, now)),
          ),
        )
        .returning();
      if (!claimed) return status(400, membershipErrors.codeInvalid);
      const expiresAt = await extendMembership({
        userId: user.id,
        levelId: claimed.levelId,
        days: claimed.days,
        source: "redeem",
        refId: claimed.code,
      });
      const [level] = await db
        .select({
          id: membershipLevel.id,
          name: membershipLevel.name,
          rank: membershipLevel.rank,
        })
        .from(membershipLevel)
        .where(eq(membershipLevel.id, claimed.levelId));
      return { level: level!, days: claimed.days, expiresAt };
    },
    {
      auth: true,
      body: t.Object({ code: t.String({ minLength: 1, maxLength: 64 }) }),
    },
  );
