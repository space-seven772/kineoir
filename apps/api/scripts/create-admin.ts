// Create (or promote) an admin user directly in D1, without the API running.
//
//   bun run admin:create --email you@example.com [--name Admin] [--password ...] [--remote]
//
// An existing user with the same email is promoted to admin and gets the new password.
import { hashPassword } from "better-auth/crypto";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    password: { type: "string" },
    remote: { type: "boolean", default: false },
  },
});

const email = values.email?.trim().toLowerCase();
if (!email) {
  console.error(
    "用法: bun run admin:create --email you@example.com [--name Admin] [--password ...] [--remote]",
  );
  process.exit(1);
}

// Prompting keeps the password out of shell history.
const password = values.password ?? prompt("密码（至少 8 位）:") ?? "";
if (password.length < 8) {
  console.error("密码至少需要 8 位");
  process.exit(1);
}

const name = values.name?.trim() || email.split("@")[0] || email;
const target = values.remote ? "--remote" : "--local";

const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

function d1(sql: string) {
  const proc = Bun.spawnSync(
    [
      "bunx",
      "wrangler",
      "d1",
      "execute",
      "DB",
      target,
      "--json",
      "--command",
      sql,
    ],
    { cwd: `${import.meta.dir}/..`, stderr: "pipe" },
  );
  const stdout = proc.stdout.toString();
  if (proc.exitCode !== 0) {
    console.error(stdout || proc.stderr.toString());
    process.exit(1);
  }
  const parsed: { results: Record<string, unknown>[] }[] = JSON.parse(stdout);
  const [result] = parsed;
  return result?.results ?? [];
}

const hash = await hashPassword(password);
const [existing] = d1(`SELECT id FROM user WHERE email = ${quote(email)}`);

if (existing) {
  const userId = String(existing.id);
  const [credential] = d1(
    `SELECT id FROM account WHERE user_id = ${quote(userId)} AND provider_id = 'credential'`,
  );
  d1(
    [
      `UPDATE user SET role = 'admin', is_anonymous = false WHERE id = ${quote(userId)};`,
      credential
        ? `UPDATE account SET password = ${quote(hash)} WHERE id = ${quote(String(credential.id))};`
        : `INSERT INTO account (id, account_id, provider_id, user_id, password) VALUES (${quote(crypto.randomUUID())}, ${quote(userId)}, 'credential', ${quote(userId)}, ${quote(hash)});`,
    ].join("\n"),
  );
  console.log(`已将 ${email} 设为管理员并重置密码（${target.slice(2)}）`);
} else {
  const userId = crypto.randomUUID();
  d1(
    [
      `INSERT INTO user (id, name, email, email_verified, role) VALUES (${quote(userId)}, ${quote(name)}, ${quote(email)}, true, 'admin');`,
      `INSERT INTO account (id, account_id, provider_id, user_id, password) VALUES (${quote(crypto.randomUUID())}, ${quote(userId)}, 'credential', ${quote(userId)}, ${quote(hash)});`,
    ].join("\n"),
  );
  console.log(`已创建管理员 ${email}（${target.slice(2)}）`);
}
