import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { LoginForm } from "@/components/login-form";
import { authClient, isAdmin } from "@/lib/auth";
import { meQuery, safeRedirect } from "@/lib/query";

export const Route = createFileRoute("/login")({
  validateSearch: (search): { redirect?: string } => ({
    redirect: safeRedirect(search.redirect),
  }),
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(meQuery);
    if (isAdmin(user)) {
      throw redirect({ href: search.redirect ?? "/" });
    }
  },
  staticData: { title: "登录" },
  component: Login,
});

function Login() {
  const router = useRouter();
  const { queryClient } = Route.useRouteContext();
  const search = Route.useSearch();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function signIn(values: { email: string; password: string }) {
    setPending(true);
    setError(undefined);

    const { data, error } = await authClient.signIn.email(values);

    if (error) {
      setError(error.message ?? "登录失败，请重试");
      setPending(false);
      return;
    }

    if (!isAdmin(data.user)) {
      await authClient.signOut();
      setError("该账号没有管理员权限");
      setPending(false);
      return;
    }

    // `ensureQueryData` in the route guards would otherwise reuse the cached signed-out `null`.
    queryClient.removeQueries({ queryKey: meQuery.queryKey });
    await router.navigate({ href: search.redirect ?? "/", replace: true });
  }

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 md:p-10">
      <div className="w-full max-w-sm">
        <LoginForm error={error} pending={pending} onSubmit={signIn} />
      </div>
    </div>
  );
}
