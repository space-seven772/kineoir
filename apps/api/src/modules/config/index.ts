import { env } from "cloudflare:workers";
import { Elysia, t } from "elysia";

// Public, non-secret settings for the www client.
export const config = new Elysia({ name: "module.config" }).get(
  "/config",
  () => ({ supportChatUrl: env.SUPPORT_CHAT_URL || null }),
  {
    response: t.Object({ supportChatUrl: t.Nullable(t.String()) }),
  },
);
