import { Elysia } from "elysia";
import { betterAuthInstance } from ".";

// Mounted once by the app. Kept out of `auth` because every module uses that plugin,
// and each copy of the mount would add a catch-all route under the module's prefix
// (a duplicate catch-all is not precompiled, and Workers forbid compiling at request time).
export const authHandler = new Elysia({ name: "better-auth-handler" }).mount(
  betterAuthInstance.handler,
);

export const auth = new Elysia({ name: "better-auth" }).macro({
  auth: {
    async resolve({ status, request: { headers } }) {
      const session = await betterAuthInstance.api.getSession({ headers });
      if (!session) return status(401, "Unauthorized");
      return { user: session.user, session: session.session };
    },
  },
  // Public routes that personalise the response when signed in.
  viewer: {
    async resolve({ request: { headers } }) {
      const session = await betterAuthInstance.api.getSession({ headers });
      return { viewer: session?.user ?? null };
    },
  },
  admin: {
    async resolve({ status, request: { headers } }) {
      const session = await betterAuthInstance.api.getSession({ headers });
      if (!session) return status(401, "Unauthorized");
      if (!hasRole(session.user.role, "admin")) return status(403, "Forbidden");
      return { user: session.user, session: session.session };
    },
  },
});

// better-auth stores multiple roles as a comma-separated string.
export function hasRole(roles: string | null | undefined, role: string) {
  return Boolean(
    roles
      ?.split(",")
      .map((value) => value.trim())
      .includes(role),
  );
}
