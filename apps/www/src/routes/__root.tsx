import { Toaster } from "@kineoir/ui/components/sonner";
import { TooltipProvider } from "@kineoir/ui/components/tooltip";
import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth";
import { meQuery } from "@/lib/query";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    // First visit: silently start an anonymous session so likes/favorites work before signing up.
    beforeLoad: async ({ context: { queryClient } }) => {
      try {
        if (await queryClient.ensureQueryData(meQuery)) return;
        const { error } = await authClient.signIn.anonymous();
        if (!error) await queryClient.refetchQueries(meQuery);
      } catch {
        // The catalogue is public: keep browsing even if the API is unreachable.
      }
    },
    component: RootComponent,
  },
);

function RootComponent() {
  const { theme } = useTheme();
  return (
    <TooltipProvider>
      <AppShell>
        <Outlet />
        <Toaster theme={theme} position="top-center" richColors />
      </AppShell>
    </TooltipProvider>
  );
}
