import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { healthQuery } from "@/lib/query";

export const Route = createFileRoute("/_app/")({
  loader: ({ context }) => context.queryClient.prefetchQuery(healthQuery),
  staticData: { title: "仪表盘" },
  component: Dashboard,
});

function Dashboard() {
  const { user } = Route.useRouteContext();
  const { data, isError } = useQuery(healthQuery);
  const status = isError ? "不可用" : data?.status === "ok" ? "正常" : "…";

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Card>
        <CardHeader>
          <CardDescription>当前用户</CardDescription>
          <CardTitle>{user.name}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {user.email}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardDescription>API 状态</CardDescription>
          <CardTitle>{status}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          GET /api/health
        </CardContent>
      </Card>
    </div>
  );
}
