import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@kineoir/ui/components/field";
import { Input } from "@kineoir/ui/components/input";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { toast } from "@kineoir/ui/components/sonner";
import { Spinner } from "@kineoir/ui/components/spinner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/content";
import { unwrap } from "@/lib/query";
import { clientConfigQuery, type ClientConfig } from "@/lib/settings";

export const Route = createFileRoute("/_app/settings")({
  loader: ({ context }) => context.queryClient.prefetchQuery(clientConfigQuery),
  staticData: { title: "客户端配置" },
  component: RouteComponent,
});

function RouteComponent() {
  const { data } = useQuery(clientConfigQuery);

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>客户端配置</CardTitle>
        <CardDescription>前台网站读取的公开配置，保存后立即生效</CardDescription>
      </CardHeader>
      {data ? (
        <ClientConfigForm initial={data} />
      ) : (
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      )}
    </Card>
  );
}

function ClientConfigForm({ initial }: { initial: ClientConfig }) {
  const queryClient = useQueryClient();
  const [supportChatUrl, setSupportChatUrl] = useState(
    initial.supportChatUrl ?? "",
  );
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const saved = await unwrap(
        api.admin.config.put({
          supportChatUrl: supportChatUrl.trim() || null,
        }),
      );
      queryClient.setQueryData(clientConfigQuery.queryKey, saved);
      toast.success("配置已保存");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="support-chat-url">客服地址</FieldLabel>
            <Input
              id="support-chat-url"
              type="url"
              pattern="https?://\S+"
              maxLength={500}
              placeholder="https://"
              value={supportChatUrl}
              onChange={(event) => setSupportChatUrl(event.target.value)}
            />
            <FieldDescription>
              前台右下角「联系客服」以 iframe 打开该地址，留空则隐藏按钮
            </FieldDescription>
          </Field>
        </FieldGroup>
      </CardContent>
      <CardFooter>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          保存
        </Button>
      </CardFooter>
    </form>
  );
}
