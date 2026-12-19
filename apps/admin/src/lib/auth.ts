import { createAuthClient } from "better-auth/react";

// Same-origin: the admin Worker proxies /api/* to the api Worker, which mounts better-auth at /api/auth.
export const authClient = createAuthClient({
  baseURL: `${window.location.origin}/api/auth`,
});
