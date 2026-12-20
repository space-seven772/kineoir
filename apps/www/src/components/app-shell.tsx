import { Avatar, AvatarFallback } from "@kineoir/ui/components/avatar";
import { Button } from "@kineoir/ui/components/button";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { HouseIcon, UserRoundIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { sections } from "@/lib/content";
import { meQuery } from "@/lib/query";

const navItems = [
  { to: "/", label: "主页", icon: HouseIcon } as const,
  ...sections.map((section) => ({
    to: `/${section.path}` as const,
    label: section.label,
    icon: section.icon,
  })),
  { to: "/me", label: "我的", icon: UserRoundIcon } as const,
];

function useActivePath() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return navItems.findLast((item) =>
    item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
  )?.to;
}

function UserButton() {
  const { data: user } = useQuery(meQuery);
  if (!user || user.isAnonymous) {
    return (
      <Button size="sm" render={<Link to="/login" />} nativeButton={false}>
        登录
      </Button>
    );
  }
  return (
    <Link to="/me" aria-label="我的">
      <Avatar>
        <AvatarFallback>{user.name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const active = useActivePath();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
          <Link to="/" className="font-heading text-lg font-semibold">
            Kineoir
          </Link>
          <nav className="hidden flex-1 items-center gap-1 md:flex">
            {navItems.slice(0, -1).map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "relative rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
                  active === item.to && "text-foreground",
                )}
              >
                {active === item.to && (
                  <motion.span
                    layoutId="nav-desktop"
                    className="absolute inset-0 -z-10 rounded-full bg-muted"
                  />
                )}
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto">
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-24 md:pb-10">
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className={cn(
              "relative flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground",
              active === item.to && "text-foreground",
            )}
          >
            {active === item.to && (
              <motion.span
                layoutId="nav-mobile"
                className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary"
              />
            )}
            <item.icon className="size-5" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
