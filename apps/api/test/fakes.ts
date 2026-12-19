// In-memory stand-ins for the D1 and R2 bindings, enough for drizzle-orm/d1 and the storage module.
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Params = (string | number | bigint | boolean | null | Uint8Array)[];

export function createD1(migrationsDir: string) {
  const sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    for (const statement of readFileSync(join(migrationsDir, file), "utf8").split("--> statement-breakpoint")) {
      if (statement.trim()) sqlite.exec(statement);
    }
  }

  const statement = (sql: string, params: Params = []) => ({
    bind: (...next: Params) => statement(sql, next),
    all: async () => ({ results: sqlite.query(sql).all(...params), success: true, meta: {} }),
    raw: async () => sqlite.query(sql).values(...params),
    first: async () => sqlite.query(sql).get(...params),
    run: async () => {
      const { changes } = sqlite.query(sql).run(...params);
      return { results: [], success: true, meta: { changes } };
    },
  });
  type Statement = ReturnType<typeof statement>;

  return {
    sqlite,
    binding: {
      prepare: (sql: string) => statement(sql),
      batch: async (statements: Statement[]) => {
        sqlite.exec("BEGIN");
        try {
          const results = [];
          for (const stmt of statements) results.push(await stmt.all());
          sqlite.exec("COMMIT");
          return results;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
    } as unknown as D1Database,
  };
}

export function createR2() {
  const store = new Map<string, { data: Uint8Array; contentType?: string; uploaded: Date }>();

  const meta = (key: string) => {
    const entry = store.get(key)!;
    return {
      key,
      size: entry.data.byteLength,
      uploaded: entry.uploaded,
      httpEtag: `"${key}"`,
      httpMetadata: { contentType: entry.contentType },
      writeHttpMetadata(headers: Headers) {
        if (entry.contentType) headers.set("content-type", entry.contentType);
      },
    };
  };

  const bucket = {
    async put(key: string, body: ReadableStream | string | ArrayBuffer, options?: R2PutOptions) {
      const data = new Uint8Array(await new Response(body).arrayBuffer());
      const contentType = (options?.httpMetadata as R2HTTPMetadata | undefined)?.contentType;
      store.set(key, { data, contentType, uploaded: new Date() });
      return meta(key);
    },
    async get(key: string, options?: { range?: Headers }) {
      const entry = store.get(key);
      if (!entry) return null;
      const match = options?.range?.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
      const offset = match ? Number(match[1]) : 0;
      const end = match?.[2] ? Number(match[2]) + 1 : entry.data.byteLength;
      return {
        ...meta(key),
        range: match ? { offset, length: end - offset } : undefined,
        body: new Response(entry.data.slice(offset, end)).body,
      };
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix = "", delimiter }: R2ListOptions = {}) {
      const objects = [];
      const folders = new Set<string>();
      for (const key of [...store.keys()].sort()) {
        if (!key.startsWith(prefix)) continue;
        const rest = key.slice(prefix.length);
        const cut = delimiter ? rest.indexOf(delimiter) : -1;
        if (cut >= 0) folders.add(prefix + rest.slice(0, cut + 1));
        else objects.push(meta(key));
      }
      return { objects, delimitedPrefixes: [...folders], truncated: false };
    },
  };
  return bucket as unknown as R2Bucket;
}
