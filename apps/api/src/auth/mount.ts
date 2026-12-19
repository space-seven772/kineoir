import { Elysia } from "elysia";
import { betterAuthInstance } from ".";

export const auth = new Elysia({ name: "better-auth" })
  .mount(betterAuthInstance.handler)
  .macro({
    auth: {
      async resolve({ status, request: { headers } }) {
        const session = await betterAuthInstance.api.getSession({ headers });
        if (!session) return status(401, "Unauthorized");
        return { user: session.user, session: session.session };
      },
    },
    admin: {
      async resolve({ status, request: { headers } }) {
        const session = await betterAuthInstance.api.getSession({ headers });
        if (!session) return status(401, "Unauthorized");
        if (!hasRole(session.user.role, "admin"))
          return status(403, "Forbidden");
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
