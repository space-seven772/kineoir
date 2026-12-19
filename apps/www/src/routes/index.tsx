import { Button } from "@kineoir/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { healthQuery } from "@/lib/query";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.prefetchQuery(healthQuery),
  component: Index,
});

function Index() {
  const { data, isError } = useQuery(healthQuery);
  const status = isError ? "unreachable" : (data?.status ?? "…");

  return (
    <div className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="font-medium">Hello, world!</h1>
      <p className="text-sm text-muted-foreground">API: {status}</p>
      <Button>Button</Button>
    </div>
  );
}
