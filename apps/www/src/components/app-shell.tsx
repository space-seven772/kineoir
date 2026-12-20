import { Avatar, AvatarFallback } from "@kineoir/ui/components/avatar";
import { Button } from "@kineoir/ui/components/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@kineoir/ui/components/sidebar";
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
  ArrowLeftIcon,
  HouseIcon,
  SearchIcon,
  UserRoundIcon,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { SearchForm } from "@/components/search-form";
import { sections } from "@/lib/content";
import { meQuery } from "@/lib/query";

const homeItem = { to: "/", label: "主页", icon: HouseIcon } as const;
const meItem = { to: "/me", label: "我的", icon: UserRoundIcon } as const;
const sectionItems = sections.map((section) => ({
  to: `/${section.path}` as const,
  label: section.label,
  icon: section.icon,
}));
const navItems = [homeItem, ...sectionItems, meItem];

function useActivePath() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return navItems.findLast((item) =>
    item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
  )?.to;
}

function useUser() {
  const { data: user } = useQuery(meQuery);
  return user && !user.isAnonymous ? user : null;
}

function AuthButtons({ className }: { className?: string }) {
  return (
    <div className={cn("flex gap-2", className)}>
      <Button
        variant="secondary"
        render={<Link to="/login" />}
        nativeButton={false}
      >
        登录
      </Button>
      <Button render={<Link to="/register" />} nativeButton={false}>
        注册
      </Button>
    </div>
  );
}

function UserAvatar({ name }: { name: string }) {
  return (
    <Avatar>
      <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

function AppSidebar() {
  const active = useActivePath();
  const user = useUser();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { setOpenMobile } = useSidebar();

  // The mobile sidebar is a sheet: close it after navigating.
  useEffect(() => setOpenMobile(false), [pathname, setOpenMobile]);

  const renderItems = (items: readonly (typeof navItems)[number][]) =>
    items.map((item) => (
      <SidebarMenuItem key={item.to}>
        <SidebarMenuButton
          isActive={active === item.to}
          tooltip={item.label}
          render={<Link to={item.to} />}
        >
          <item.icon />
          <span>{item.label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ));

  return (
    <Sidebar variant="floating" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link to="/" />}>
              <img
                src="/favicon.svg"
                alt=""
                className="aspect-square size-8 shrink-0"
              />
              <span className="font-heading text-lg font-semibold tracking-tight">
                Kineoir
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>{renderItems([homeItem])}</SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>分类</SidebarGroupLabel>
          <SidebarMenu>{renderItems(sectionItems)}</SidebarMenu>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>我的</SidebarGroupLabel>
          <SidebarMenu>{renderItems([meItem])}</SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        {user ? (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton size="lg" render={<Link to="/me" />}>
                <UserAvatar name={user.name} />
                <span className="truncate font-medium">{user.name}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        ) : (
          <div className="flex flex-col gap-3 rounded-xl bg-sidebar-accent p-3 group-data-[collapsible=icon]:hidden">
            <p className="text-xs text-muted-foreground">
              登录后收藏和观看记录会同步到账号
            </p>
            <AuthButtons className="*:flex-1" />
          </div>
        )}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function TopBar() {
  const { q } = useSearch({ strict: false });
  const router = useRouter();
  const canGoBack = useCanGoBack();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 bg-background/80 px-4 backdrop-blur-lg md:px-6">
      <SidebarTrigger className="-ml-1" />
      {canGoBack && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="返回"
          onClick={() => router.history.back()}
        >
          <ArrowLeftIcon />
        </Button>
      )}
      <Link
        to="/"
        className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight md:hidden"
      >
        <img src="/favicon.svg" alt="" className="size-6" />
        <span className="hidden md:block">Kineoir</span>
      </Link>
      <SearchForm
        defaultValue={q}
        className="mx-auto hidden w-full max-w-md md:block"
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
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar />
        <main className="mx-auto w-full max-w-[100rem] flex-1 px-4 pb-24 md:px-8 lg:px-12 pb-12">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
