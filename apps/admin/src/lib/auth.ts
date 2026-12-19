import { adminClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin: the admin Worker proxies /api/* to the api Worker, which mounts better-auth at /api/auth.
export const authClient = createAuthClient({
  baseURL: `${window.location.origin}/api/auth`,
  plugins: [adminClient()],
});

// better-auth stores multiple roles as a comma-separated string.
export function isAdmin(user: { role?: string | null } | null | undefined) {
  return Boolean(
    user?.role
      ?.split(",")
      .map((role) => role.trim())
      .includes("admin"),
  );
}
