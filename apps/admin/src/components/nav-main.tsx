import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@kineoir/ui/components/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@kineoir/ui/components/sidebar";
import { Link, useMatchRoute, type LinkProps } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";

export type NavItem = {
  title: string;
  to: LinkProps["to"];
  icon?: React.ReactNode;
  items?: { title: string; to: LinkProps["to"] }[];
};

export function NavMain({ label, items }: { label: string; items: NavItem[] }) {
  const matchRoute = useMatchRoute();
  const isActive = (to: LinkProps["to"]) =>
    Boolean(matchRoute({ to, fuzzy: to !== "/" }));

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) =>
          item.items?.length ? (
            <Collapsible
              key={item.title}
              defaultOpen={isActive(item.to)}
              className="group/collapsible"
              render={<SidebarMenuItem />}
            >
              <CollapsibleTrigger
                render={<SidebarMenuButton tooltip={item.title} />}
              >
                {item.icon}
                <span>{item.title}</span>
                <ChevronRightIcon className="ml-auto transition-transform duration-200 group-data-open/collapsible:rotate-90" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <SidebarMenuSub>
                  {item.items.map((subItem) => (
                    <SidebarMenuSubItem key={subItem.title}>
                      <SidebarMenuSubButton
                        isActive={isActive(subItem.to)}
                        render={<Link to={subItem.to} />}
                      >
                        <span>{subItem.title}</span>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  ))}
                </SidebarMenuSub>
              </CollapsibleContent>
            </Collapsible>
          ) : (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                tooltip={item.title}
                isActive={isActive(item.to)}
                render={<Link to={item.to} />}
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ),
        )}
      </SidebarMenu>
    </SidebarGroup>
  );
}
