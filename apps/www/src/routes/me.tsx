import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@kineoir/ui/components/avatar";
import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Card, CardContent } from "@kineoir/ui/components/card";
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
import {
  ChevronRightIcon,
  CrownIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  StarIcon,
  SunIcon,
} from "lucide-react";
import { useState } from "react";
import { ContentGrid } from "@/components/content-card";
import { useTheme } from "@/components/theme-provider";
import { WatchHistory } from "@/components/watch-history";
import { authClient } from "@/lib/auth";
import { sections, type ContentType } from "@/lib/content";
import { daysLeft, formatDay, myMembershipQuery } from "@/lib/membership";
import { favoritesQuery, meQuery } from "@/lib/query";

export const Route = createFileRoute("/me")({
  component: Me,
});

const themes = [
  { value: "light", label: "浅色", icon: SunIcon },
  { value: "dark", label: "深色", icon: MoonIcon },
  { value: "system", label: "系统", icon: MonitorIcon },
] as const;

const joinedFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "long" });

function Me() {
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const { data: user } = useQuery(meQuery);
  const [type, setType] = useState<ContentType | "all">("all");
  const filter = type === "all" ? undefined : type;
  const favorites = useInfiniteQuery({
    ...favoritesQuery(filter),
    enabled: !!user,
  });
  const guest = !user || user.isAnonymous;
  const sectionLabel = sections.find((item) => item.type === filter)?.label;

  // Back to a fresh anonymous session, like a first visit.
  async function signOut() {
    await authClient.signOut();
    await authClient.signIn.anonymous();
    await queryClient.invalidateQueries();
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar className="size-16">
            {!guest && user.image && (
              <AvatarImage src={user.image} alt={user.name} />
            )}
            <AvatarFallback className="text-xl">
              {guest ? "游" : user.name.slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate font-heading text-2xl font-semibold">
                {guest ? "游客" : user.name}
              </h1>
              <Badge variant={guest ? "outline" : "secondary"}>
                {guest ? "未登录" : "已登录"}
              </Badge>
            </div>
            <p className="truncate text-sm text-muted-foreground">
              {guest ? "登录后可发表评论，收藏会同步到账号" : user.email}
            </p>
            {!guest && (
              <p className="text-xs text-muted-foreground">
                {joinedFormat.format(new Date(user.createdAt))} 加入
              </p>
            )}
          </div>
        </div>
        {guest && (
          <div className="flex gap-2 sm:shrink-0">
            <Button
              variant="outline"
              className="flex-1 sm:flex-none"
              render={<Link to="/register" />}
              nativeButton={false}
            >
              注册
            </Button>
            <Button
              className="flex-1 sm:flex-none"
              render={<Link to="/login" />}
              nativeButton={false}
            >
              登录
            </Button>
          </div>
        )}
      </header>

      <MembershipCard guest={!!guest} />

      <WatchHistory />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
            <StarIcon className="size-5" />
            我的收藏
          </h2>
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[type]}
            onValueChange={([value]) => {
              if (value === "all") setType("all");
              const next = sections.find((item) => item.type === value);
              if (next) setType(next.type);
            }}
          >
            <ToggleGroupItem value="all">全部</ToggleGroupItem>
            {sections.map((section) => (
              <ToggleGroupItem key={section.type} value={section.type}>
                {section.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <ContentGrid
          type={filter}
          items={favorites.data?.pages.flatMap((page) => page.items)}
          isLoading={!user || favorites.isLoading}
          hasNextPage={favorites.hasNextPage}
          isFetchingNextPage={favorites.isFetchingNextPage}
          onLoadMore={() => favorites.fetchNextPage()}
          emptyText={`还没有收藏${sectionLabel ?? ""}`}
        />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-heading text-lg font-semibold">设置</h2>
        <Card size="sm">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <p className="font-medium">外观</p>
              <p className="text-xs text-muted-foreground">
                选择浅色、深色或跟随系统
              </p>
            </div>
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
          </CardContent>
        </Card>
      </section>

      {!guest && (
        <Button
          variant="outline"
          className="self-center text-destructive hover:text-destructive"
          onClick={signOut}
        >
          <LogOutIcon data-icon="inline-start" />
          退出登录
        </Button>
      )}
    </div>
  );
}

function MembershipCard({ guest }: { guest: boolean }) {
  const { data } = useQuery({ ...myMembershipQuery, enabled: !guest });
  const level = data?.level;
  return (
    <Link
      to="/vip"
      className="group flex items-center gap-4 rounded-2xl bg-linear-to-r from-amber-500/20 via-amber-500/10 to-transparent p-4 ring-1 ring-amber-500/20 transition-colors hover:from-amber-500/25"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
        <CrownIcon className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium">{level ? level.name : "普通会员"}</p>
        <p className="truncate text-xs text-muted-foreground">
          {level
            ? `${formatDay(level.expiresAt)} 到期 · 剩余 ${daysLeft(level.expiresAt)} 天`
            : "开通会员，解锁 VIP 影片与会员剧集"}
        </p>
      </div>
      <span className="flex shrink-0 items-center text-sm font-medium text-amber-600 dark:text-amber-400">
        {level ? "续费 / 兑换" : "开通会员"}
        <ChevronRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
