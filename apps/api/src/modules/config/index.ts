import { Elysia } from "elysia";
import { auth } from "../../auth/mount";
import {
  clientConfigSchema,
  getClientConfig,
  saveClientConfig,
} from "../../lib/settings";

// Public, non-secret settings for the www client.
export const config = new Elysia({ name: "module.config" }).get(
  "/config",
  () => getClientConfig(),
  { response: clientConfigSchema },
);

export const configAdmin = new Elysia({
  name: "module.config-admin",
  prefix: "/admin/config",
})
  .use(auth)
  .guard({ admin: true })
  .get("/", () => getClientConfig(), { response: clientConfigSchema })
  .put(
    "/",
    async ({ body }) => {
      await saveClientConfig(body);
      return getClientConfig();
    },
    { body: clientConfigSchema, response: clientConfigSchema },
  );
