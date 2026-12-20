import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthForm } from "@/components/auth-form";
import { meQuery, safeRedirect } from "@/lib/query";

export const Route = createFileRoute("/register")({
  validateSearch: (search): { redirect?: string } => ({
    redirect: safeRedirect(search.redirect),
  }),
  beforeLoad: async ({ context, search }) => {
    const user = await context.queryClient.ensureQueryData(meQuery);
    if (user && !user.isAnonymous)
      throw redirect({ href: search.redirect ?? "/me" });
  },
  component: () => (
    <AuthForm mode="register" redirect={Route.useSearch().redirect} />
  ),
});
