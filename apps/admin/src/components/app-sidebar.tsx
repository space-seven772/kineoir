import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@kineoir/ui/components/sidebar";
import { Link } from "@tanstack/react-router";
import {
  CrownIcon,
  DatabaseIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  PackageIcon,
  SettingsIcon,
  TicketIcon,
  UsersIcon,
} from "lucide-react";
import { NavMain, type NavItem } from "@/components/nav-main";
import { NavUser, type NavUserProps } from "@/components/nav-user";
import { contentTypeMeta } from "@/lib/content";

// Items with `items` render as collapsible groups.
const navMain: NavItem[] = [
  { title: "仪表盘", to: "/", icon: <LayoutDashboardIcon /> },
];

const navContent: NavItem[] = Object.values(contentTypeMeta).map((meta) => ({
  title: meta.label,
  to: meta.path,
  icon: <meta.icon />,
}));

const navInteractions: NavItem[] = [
  { title: "评论管理", to: "/comments", icon: <MessageSquareIcon /> },
];

const navMembership: NavItem[] = [
  { title: "会员等级", to: "/membership/levels", icon: <CrownIcon /> },
  { title: "会员套餐", to: "/membership/plans", icon: <PackageIcon /> },
  { title: "会员用户", to: "/membership/users", icon: <UsersIcon /> },
  { title: "兑换码", to: "/membership/codes", icon: <TicketIcon /> },
];

const navResources: NavItem[] = [
  { title: "资源存储", to: "/storage", icon: <DatabaseIcon /> },
];

const navSystem: NavItem[] = [
  { title: "客户端配置", to: "/settings", icon: <SettingsIcon /> },
];

export function AppSidebar({
  user,
  ...props
}: React.ComponentProps<typeof Sidebar> & NavUserProps) {
  return (
    <Sidebar collapsible="icon" {...props}>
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
        <NavMain label="导航" items={navMain} />
        <NavMain label="内容管理" items={navContent} />
        <NavMain label="互动" items={navInteractions} />
        <NavMain label="会员" items={navMembership} />
        <NavMain label="资源" items={navResources} />
        <NavMain label="系统" items={navSystem} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
