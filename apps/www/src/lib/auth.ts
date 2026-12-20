import { anonymousClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Same-origin: the www Worker proxies /api/* to the api Worker, which mounts better-auth at /api/auth.
export const authClient = createAuthClient({
  baseURL: `${window.location.origin}/api/auth`,
  plugins: [anonymousClient()],
});

// Accounts are username + password; better-auth needs an email, so it is derived from the username.
const EMAIL_DOMAIN = "kineoir.org";
export const USERNAME_PATTERN = "[A-Za-z0-9_]{3,20}";
export const toEmail = (username: string) =>
  `${username.trim().toLowerCase()}@${EMAIL_DOMAIN}`;

const errorMessages: Record<string, string> = {
  USER_ALREADY_EXISTS: "用户名已被注册",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "用户名已被注册",
  INVALID_EMAIL_OR_PASSWORD: "用户名或密码错误",
  PASSWORD_TOO_SHORT: "密码至少 8 位",
  PASSWORD_TOO_LONG: "密码过长",
};

export function authErrorMessage(error: { code?: string; message?: string }) {
  return (
    (error.code && errorMessages[error.code]) ||
    error.message ||
    "操作失败，请重试"
  );
}
