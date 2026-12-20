import { Avatar, AvatarFallback } from "@kineoir/ui/components/avatar";
import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@kineoir/ui/components/toggle-group";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { ContentGrid } from "@/components/content-card";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth";
import { favoritesQuery, meQuery } from "@/lib/query";

export const Route = createFileRoute("/me")({
  component: Me,
});

const themes = [
  { value: "light", label: "浅色", icon: SunIcon },
  { value: "dark", label: "深色", icon: MoonIcon },
  { value: "system", label: "系统", icon: MonitorIcon },
] as const;

function Me() {
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const { data: user } = useQuery(meQuery);
  const favorites = useInfiniteQuery({ ...favoritesQuery, enabled: !!user });
  const guest = !user || user.isAnonymous;

  // Back to a fresh anonymous session, like a first visit.
  async function signOut() {
    await authClient.signOut();
    await authClient.signIn.anonymous();
    await queryClient.invalidateQueries();
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex items-center gap-3">
          <Avatar className="size-12">
            <AvatarFallback>
              {guest ? "游" : user.name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <span className="truncate">{guest ? "游客" : user.name}</span>
              <Badge variant="secondary">{guest ? "未登录" : "已登录"}</Badge>
            </CardTitle>
            <CardDescription>
              {guest ? "登录后可评论，收藏会同步到账号" : "欢迎回来"}
            </CardDescription>
          </div>
          <CardAction className="flex gap-2">
            {guest ? (
              <>
                <Button
                  variant="outline"
                  render={<Link to="/register" />}
                  nativeButton={false}
                >
                  注册
                </Button>
                <Button render={<Link to="/login" />} nativeButton={false}>
                  登录
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={signOut}>
                <LogOutIcon data-icon="inline-start" />
                退出
              </Button>
            )}
          </CardAction>
        </CardHeader>
      </Card>

      <section className="flex items-center justify-between gap-4">
        <h2 className="font-heading text-lg font-semibold">外观</h2>
        <ToggleGroup
          variant="outline"
          value={[theme]}
          onValueChange={([value]) => {
            const next = themes.find((item) => item.value === value);
            if (next) setTheme(next.value);
          }}
        >
          {themes.map((item) => (
            <ToggleGroupItem
              key={item.value}
              value={item.value}
              aria-label={item.label}
            >
              <item.icon />
              <span className="hidden sm:inline">{item.label}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-heading text-lg font-semibold">我的收藏</h2>
        <ContentGrid
          items={favorites.data?.pages.flatMap((page) => page.items)}
          isLoading={favorites.isLoading}
          hasNextPage={favorites.hasNextPage}
          isFetchingNextPage={favorites.isFetchingNextPage}
          onLoadMore={() => favorites.fetchNextPage()}
          emptyText="还没有收藏"
        />
      </section>
    </div>
  );
}
