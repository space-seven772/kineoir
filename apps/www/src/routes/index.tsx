import { Button } from "@kineoir/ui/components/button";
import { createFileRoute } from "@tanstack/react-router";
import { api } from "@/lib/api";

export const Route = createFileRoute("/")({
  loader: async () => {
    const { data, error } = await api.health.get();
    return { status: error ? "unreachable" : data.status };
  },
  component: Index,
});

function Index() {
  const { status } = Route.useLoaderData();

  return (
    <div className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="font-medium">Hello, world!</h1>
      <p className="text-sm text-muted-foreground">API: {status}</p>
      <Button>Button</Button>
    </div>
  );
}
