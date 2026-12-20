import { Avatar, AvatarFallback } from "@kineoir/ui/components/avatar";
import { Button } from "@kineoir/ui/components/button";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  useCanGoBack,
  useRouter,
  useRouterState,
  useSearch,
} from "@tanstack/react-router";
import {
  BookBookmarkIcon,
  BookOpenIcon,
  FilmSlateIcon,
  HouseIcon,
  type Icon,
  MonitorPlayIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import { ArrowLeftIcon, SearchIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { SearchForm } from "@/components/search-form";
import { type Section, sections } from "@/lib/content";
import { meQuery } from "@/lib/query";

const sectionIcons: Record<Section["type"], Icon> = {
  video: MonitorPlayIcon,
  comic: BookOpenIcon,
  novel: BookBookmarkIcon,
  drama: FilmSlateIcon,
};

const navItems = [
  { to: "/", label: "主页", icon: HouseIcon } as const,
  ...sections.map((section) => ({
    to: `/${section.path}` as const,
    label: section.label,
    icon: sectionIcons[section.type],
  })),
  { to: "/me", label: "我的", icon: UserCircleIcon } as const,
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
      <div className="flex gap-2">
        <Button
          variant="ghost"
          size="sm"
          render={<Link to="/login" />}
          nativeButton={false}
        >
          登录
        </Button>
        <Button size="sm" render={<Link to="/register" />} nativeButton={false}>
          注册
        </Button>
      </div>
    );
  }
  return (
    <Link to="/me" aria-label="我的" title={user.name}>
      <Avatar>
        <AvatarFallback>{user.name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
    </Link>
  );
}

function TopBar({ active }: { active?: string }) {
  const { q } = useSearch({ strict: false });
  const router = useRouter();
  const canGoBack = useCanGoBack();

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-lg">
      <div className="mx-auto flex h-14 max-w-[100rem] items-center gap-3 px-4 md:h-16 md:gap-6 md:px-8 lg:px-12">
        {canGoBack && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="返回"
            className="-ml-1 md:hidden"
            onClick={() => router.history.back()}
          >
            <ArrowLeftIcon />
          </Button>
        )}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2 font-heading text-lg font-semibold tracking-tight"
        >
          <img src="/favicon.svg" alt="" className="size-7" />
          Kineoir
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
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
        <SearchForm
          defaultValue={q}
          className="ml-auto hidden w-full max-w-xs md:block lg:max-w-sm"
        />
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Button
            variant="ghost"
            size="icon"
            aria-label="搜索"
            className="md:hidden"
            render={<Link to="/search" />}
            nativeButton={false}
          >
            <SearchIcon />
          </Button>
          <div className="hidden md:block">
            <UserButton />
          </div>
        </div>
      </div>
    </header>
  );
}

function TabBar({ active }: { active?: string }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
      {navItems.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className={cn(
            "relative flex flex-col items-center gap-0.5 py-3 text-[11px] text-muted-foreground transition-colors",
            active === item.to && "text-foreground",
          )}
        >
          {active === item.to && (
            <motion.span
              layoutId="nav-mobile"
              className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-primary"
            />
          )}
          <item.icon
            weight={active === item.to ? "fill" : "regular"}
            className="size-6"
          />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const active = useActivePath();

  return (
    <div className="flex min-h-svh flex-col">
      <TopBar active={active} />
      <main className="mx-auto w-full max-w-[100rem] flex-1 px-4 pt-4 pb-24 md:px-8 md:pt-6 md:pb-12 lg:px-12">
        {children}
      </main>
      <TabBar active={active} />
    </div>
  );
}
