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
  DatabaseIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  ShieldIcon,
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

const navResources: NavItem[] = [
  { title: "资源存储", to: "/storage", icon: <DatabaseIcon /> },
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
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                <ShieldIcon />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">Kineoir</span>
                <span className="truncate text-xs">管理后台</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain label="导航" items={navMain} />
        <NavMain label="内容管理" items={navContent} />
        <NavMain label="互动" items={navInteractions} />
        <NavMain label="资源" items={navResources} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
