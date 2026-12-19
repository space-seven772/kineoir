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
  });
