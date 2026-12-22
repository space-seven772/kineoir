import { Avatar, AvatarImage } from "@kineoir/ui/components/avatar";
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
  HouseIcon,
  MagnifyingGlassIcon,
  SquaresFourIcon,
  UserCircleIcon,
} from "@phosphor-icons/react";
import { ArrowLeftIcon, CrownIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { SearchForm } from "@/components/search-form";
import { SupportChat } from "@/components/support-chat";
import { sections } from "@/lib/content";
import { meQuery } from "@/lib/query";

const sectionPaths = sections.map((section) => `/${section.path}` as const);

const desktopNav = [
  { to: "/", label: "主页" } as const,
  ...sections.map((section) => ({
    to: `/${section.path}` as const,
    label: section.label,
  })),
];

const tabItems = [
  { to: "/", label: "主页", icon: HouseIcon, match: ["/"] },
  {
    to: "/videos",
    label: "分类",
    icon: SquaresFourIcon,
    match: sectionPaths,
  },
  {
    to: "/search",
    label: "搜索",
    icon: MagnifyingGlassIcon,
    match: ["/search"],
  },
  { to: "/me", label: "我的", icon: UserCircleIcon, match: ["/me"] },
] as const;

const isMatch = (pathname: string, to: string) =>
  to === "/" ? pathname === "/" : pathname.startsWith(to);

const rootPaths = new Set<string>(tabItems.flatMap((item) => item.match));

function usePathname() {
  return useRouterState({ select: (s) => s.location.pathname });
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
        <AvatarImage
          src="/avatar.png"
          alt={user.name}
        />
      </Avatar>
    </Link>
  );
}

function TopBar({ pathname }: { pathname: string }) {
  const active = desktopNav.findLast((item) => isMatch(pathname, item.to))?.to;
  const { q } = useSearch({ strict: false });
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const isRoot = rootPaths.has(pathname.replace(/\/+$/, "") || "/");

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-lg">
      <div className="mx-auto flex h-14 max-w-[100rem] items-center gap-3 px-4 md:h-16 md:gap-6 md:px-8 lg:px-12">
        {!isRoot && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="返回"
            className="-ml-1 md:hidden"
            onClick={() =>
              canGoBack
                ? router.history.back()
                : router.navigate({ to: "/", replace: true })
            }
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
          {desktopNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              replace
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
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto hidden text-amber-500 hover:text-amber-500 md:ml-0 md:inline-flex"
          render={<Link to="/vip" />}
          nativeButton={false}
        >
          <CrownIcon data-icon="inline-start" />
          会员
        </Button>
        <div className="hidden md:block">
          <UserButton />
        </div>
      </div>
    </header>
  );
}

function TabBar({ pathname }: { pathname: string }) {
  const active = tabItems.find((item) =>
    item.match.some((to) => isMatch(pathname, to)),
  )?.to;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
      {tabItems.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          replace
          className={cn(
            "relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] text-muted-foreground transition-colors",
            active === item.to && "text-foreground",
          )}
        >
          {active === item.to && (
            <motion.span
              layoutId="nav-mobile"
              className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-primary"
            />
          )}
          <item.icon
            weight={active === item.to ? "fill" : "regular"}
            className="size-5"
          />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-svh flex-col">
      <TopBar pathname={pathname} />
      {/* Full-width query container so pages can bleed to the viewport with cqw (unlike vw, excludes the scrollbar).
          --page-bg/--page-fg keep the page palette available inside forced-dark areas like the hero. */}
      <div className="@container flex-1 [--page-bg:var(--background)] [--page-fg:var(--foreground)]">
        <main className="mx-auto w-full max-w-[100rem] px-4 pt-4 pb-24 md:px-8 md:pt-6 md:pb-12 lg:px-12">
          {children}
        </main>
      </div>
      <TabBar pathname={pathname} />
      <SupportChat />
    </div>
  );
}
