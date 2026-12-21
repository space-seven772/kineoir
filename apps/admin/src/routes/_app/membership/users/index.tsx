import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@kineoir/ui/components/avatar";
import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@kineoir/ui/components/input-group";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kineoir/ui/components/table";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { OptionSelect, Pager } from "@/components/membership/controls";
import { LevelBadge } from "@/components/membership/level-badge";
import {
  formatDay,
  isActive,
  memberListQuery,
  parseMemberListSearch,
  remaining,
} from "@/lib/membership";

export const Route = createFileRoute("/_app/membership/users/")({
  validateSearch: parseMemberListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    context.queryClient.prefetchQuery(memberListQuery(deps)),
  staticData: { title: "会员用户" },
  component: RouteComponent,
});

const scopeItems = [
  { value: "all", label: "全部注册用户" },
  { value: "members", label: "仅有效会员" },
];

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, isPending } = useQuery({
    ...memberListQuery(search),
    placeholderData: keepPreviousData,
  });
  const [q, setQ] = useState(search.q ?? "");
  const page = search.page ?? 1;
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void navigate({
      search: { ...search, q: q.trim() || undefined, page: undefined },
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>会员用户</CardTitle>
        <CardDescription>
          为注册用户手动开通、续期或收回会员；游客账号不在此列
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} className="w-full sm:w-72">
            <InputGroup>
              <InputGroupInput
                placeholder="搜索邮箱或昵称"
                value={q}
                onChange={(event) => setQ(event.target.value)}
              />
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
            </InputGroup>
          </form>
          <OptionSelect
            className="w-40"
            items={scopeItems}
            value={search.members ? "members" : "all"}
            onValueChange={(value) =>
              navigate({
                search: {
                  ...search,
                  members: value === "members" || undefined,
                  page: undefined,
                },
              })
            }
          />
          {data && (
            <span className="ml-auto text-sm text-muted-foreground">
              共 {data.total} 人
            </span>
          )}
        </div>
        {isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : !data?.items.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>没有找到用户</EmptyTitle>
              <EmptyDescription>换个关键词或筛选条件试试</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>用户</TableHead>
                <TableHead>会员</TableHead>
                <TableHead className="hidden w-28 md:table-cell">
                  注册时间
                </TableHead>
                <TableHead className="w-24 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((row) => {
                const active = row.memberships.filter((m) =>
                  isActive(m.expiresAt),
                );
                return (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-0">
                      <div className="flex items-center gap-2">
                        <Avatar className="size-8">
                          {row.image && <AvatarImage src={row.image} alt="" />}
                          <AvatarFallback>
                            {(row.name || row.email).slice(0, 1).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {row.name || "未命名"}
                          </div>
                          <div className="truncate text-xs text-muted-foreground">
                            {row.email}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {active.length ? (
                        <div className="flex flex-wrap gap-2">
                          {active.map((m) => (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1.5"
                            >
                              <LevelBadge level={m} />
                              <span className="text-xs text-muted-foreground">
                                {formatDay(m.expiresAt)} 到期 ·{" "}
                                {remaining(m.expiresAt)}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">
                          {row.memberships.length ? "会员已过期" : "普通用户"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                      {formatDay(row.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        nativeButton={false}
                        render={
                          <Link
                            to="/membership/users/$id"
                            params={{ id: row.id }}
                          />
                        }
                      >
                        管理
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <Pager
          page={page}
          totalPages={totalPages}
          onPage={(next) => navigate({ search: { ...search, page: next } })}
        />
      </CardContent>
    </Card>
  );
}
