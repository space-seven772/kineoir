import { eq, inArray } from "drizzle-orm";
import { t } from "elysia";
import { db } from "../db";
import { appSetting } from "../db/schema";

// Public settings sent to the www client; each key is a row in app_setting, unset keys read as null.
export const clientConfigSchema = t.Object({
  supportChatUrl: t.Nullable(
    t.String({ pattern: "^https?://\\S+$", maxLength: 500 }),
  ),
});

export type ClientConfig = typeof clientConfigSchema.static;

export async function getClientConfig(): Promise<ClientConfig> {
  const rows = await db
    .select({ key: appSetting.key, value: appSetting.value })
    .from(appSetting)
    .where(inArray(appSetting.key, ["supportChatUrl"]));
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return { supportChatUrl: values.get("supportChatUrl") ?? null };
}

// null deletes the key.
function settingStatement(key: string, value: string | null) {
  return value === null
    ? db.delete(appSetting).where(eq(appSetting.key, key))
    : db
        .insert(appSetting)
        .values({ key, value })
        .onConflictDoUpdate({
          target: appSetting.key,
          set: { value, updatedAt: new Date() },
        });
}

export async function saveClientConfig(config: ClientConfig) {
  await db.batch([settingStatement("supportChatUrl", config.supportChatUrl)]);
}
