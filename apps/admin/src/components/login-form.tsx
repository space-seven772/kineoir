import { Button } from "@kineoir/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@kineoir/ui/components/field";
import { Input } from "@kineoir/ui/components/input";
import { cn } from "@kineoir/ui/lib/utils";
import { ShieldIcon } from "lucide-react";
import { useState, type FormEvent } from "react";

type LoginFormProps = Omit<React.ComponentProps<"div">, "onSubmit"> & {
  error?: string;
  pending?: boolean;
  onSubmit: (values: { email: string; password: string }) => void;
};

export function LoginForm({
  className,
  error,
  pending,
  onSubmit,
  ...props
}: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({ email, password });
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <form onSubmit={handleSubmit}>
        <FieldGroup>
          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex size-8 items-center justify-center rounded-md">
              <ShieldIcon className="size-6" />
            </div>
            <h1 className="text-xl font-bold">Kineoir 管理后台</h1>
            <FieldDescription>使用管理员账号登录</FieldDescription>
          </div>
          <Field data-invalid={Boolean(error) || undefined}>
            <FieldLabel htmlFor="email">邮箱</FieldLabel>
            <Input
              id="email"
              type="email"
              placeholder="admin@example.com"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(error) || undefined}
            />
          </Field>
          <Field data-invalid={Boolean(error) || undefined}>
            <FieldLabel htmlFor="password">密码</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error) || undefined}
            />
            {error && <FieldError>{error}</FieldError>}
          </Field>
          <Field>
            <Button type="submit" disabled={pending}>
              {pending ? "登录中…" : "登录"}
            </Button>
          </Field>
        </FieldGroup>
      </form>
    </div>
  );
}
