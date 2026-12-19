import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@kineoir/ui/components/field";
import { Input } from "@kineoir/ui/components/input";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(undefined);

    const { data, error } = await authClient.signIn.email({ email, password });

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
    <div className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Kineoir 管理后台</CardTitle>
          <CardDescription>使用邮箱和密码登录</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">邮箱</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">密码</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </Field>
              {error && <FieldError>{error}</FieldError>}
              <Button type="submit" disabled={pending}>
                {pending ? "登录中…" : "登录"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
