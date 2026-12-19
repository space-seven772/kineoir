import { Toaster } from "@kineoir/ui/components/sonner";
import { TooltipProvider } from "@kineoir/ui/components/tooltip";
import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { useTheme } from "@/components/theme-provider";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    component: RootComponent,
  },
);

function RootComponent() {
  const { theme } = useTheme();
  return (
    <TooltipProvider>
      <Outlet />
      <Toaster theme={theme} position="top-center" richColors />
    </TooltipProvider>
  );
}
