import { Button } from "@kineoir/ui/components/button";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  return (
    <div className="flex min-h-svh flex-col items-start gap-4 p-6">
      <h1 className="font-medium">Hello, world!</h1>
      <Button>Button</Button>
    </div>
  );
}
