// Admin-editable key/value settings; see src/lib/settings.ts for the known keys.
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { timestamps } from "./auth";

export const appSetting = sqliteTable("app_setting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  ...timestamps,
});
