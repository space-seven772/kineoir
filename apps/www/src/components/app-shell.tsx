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
} from "@kineoir/ui/components/sidebar";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState, useSearch } from "@tanstack/react-router";
import {
  ClapperboardIcon,
  HouseIcon,
  SearchIcon,
  UserRoundIcon,
} from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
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
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <ClapperboardIcon />
              </div>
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
  const user = useUser();
  const { q } = useSearch({ strict: false });

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 bg-background/80 px-4 backdrop-blur-lg md:px-6">
      <SidebarTrigger className="-ml-1 hidden md:inline-flex" />
      <Link
        to="/"
        className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight md:hidden"
      >
        <ClapperboardIcon className="size-5" />
        Kineoir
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
        {user ? (
          <Link to="/me" aria-label="我的">
            <UserAvatar name={user.name} />
          </Link>
        ) : (
          <AuthButtons />
        )}
      </div>
    </header>
  );
}

function BottomNav() {
  const active = useActivePath();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
      {navItems.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className={cn(
            "relative flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground transition-colors",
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
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <TopBar />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-4 pb-24 md:px-6 md:pb-12">
          {children}
        </main>
      </SidebarInset>
      <BottomNav />
    </SidebarProvider>
  );
}
