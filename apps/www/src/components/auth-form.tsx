import { BackgroundBeams } from "@kineoir/ui/components/background-beams";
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
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@kineoir/ui/components/field";
import { Input } from "@kineoir/ui/components/input";
import { Spinner } from "@kineoir/ui/components/spinner";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
  USERNAME_PATTERN,
  authClient,
  authErrorMessage,
  toEmail,
} from "@/lib/auth";

const copy = {
  login: {
    title: "登录",
    description: "登录后，游客期间的点赞和收藏会自动保留",
    submit: "登录",
    switchText: "还没有账号？",
    switchLink: "注册",
  },
  register: {
    title: "注册",
    description: "只需用户名和密码",
    submit: "注册",
    switchText: "已有账号？",
    switchLink: "登录",
  },
} as const;

export function AuthForm({
  mode,
  redirect,
}: {
  mode: "login" | "register";
  redirect?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const text = copy[mode];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" ? value : "";
    };
    const username = field("username").trim();
    const password = field("password");
    if (mode === "register" && password !== field("confirm")) {
      setError("两次输入的密码不一致");
      return;
    }

    setPending(true);
    setError(undefined);
    // Signing in/up from the anonymous session links it: its likes/favorites move to the account.
    const email = toEmail(username);
    const { error } =
      mode === "login"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: username });
    if (error) {
      setError(authErrorMessage(error));
      setPending(false);
      return;
    }
    await queryClient.invalidateQueries();
    await router.navigate({ href: redirect ?? "/me", replace: true });
  }

  return (
    <div className="relative flex min-h-[70svh] items-center justify-center">
      <BackgroundBeams />
      <Card className="relative w-full max-w-sm">
        <CardHeader>
          <CardTitle>{text.title}</CardTitle>
          <CardDescription>{text.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit}>
            <FieldGroup>
              <Field data-invalid={Boolean(error) || undefined}>
                <FieldLabel htmlFor="username">用户名</FieldLabel>
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  pattern={USERNAME_PATTERN}
                  title="3-20 位字母、数字或下划线"
                  required
                  aria-invalid={Boolean(error) || undefined}
                />
                {mode === "register" && (
                  <FieldDescription>3-20 位字母、数字或下划线</FieldDescription>
                )}
              </Field>
              <Field data-invalid={Boolean(error) || undefined}>
                <FieldLabel htmlFor="password">密码</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  minLength={8}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  required
                  aria-invalid={Boolean(error) || undefined}
                />
              </Field>
              {mode === "register" && (
                <Field data-invalid={Boolean(error) || undefined}>
                  <FieldLabel htmlFor="confirm">确认密码</FieldLabel>
                  <Input
                    id="confirm"
                    name="confirm"
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    required
                    aria-invalid={Boolean(error) || undefined}
                  />
                </Field>
              )}
              {error && <FieldError>{error}</FieldError>}
              <Field>
                <Button type="submit" disabled={pending}>
                  {pending && <Spinner data-icon="inline-start" />}
                  {text.submit}
                </Button>
                <FieldDescription className="text-center">
                  {text.switchText}
                  <Link
                    to={mode === "login" ? "/register" : "/login"}
                    search={{ redirect }}
                    replace
                  >
                    {text.switchLink}
                  </Link>
                </FieldDescription>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
