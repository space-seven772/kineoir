import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kineoir/ui/components/alert-dialog";
import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kineoir/ui/components/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@kineoir/ui/components/input-group";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@kineoir/ui/components/pagination";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@kineoir/ui/components/select";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kineoir/ui/components/table";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  HeartIcon,
  MessageSquareIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TagsIcon,
  Trash2Icon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "@kineoir/ui/components/sonner";
import { api } from "@/lib/api";
import {
  contentListQuery,
  contentStatusItems,
  contentStatusMeta,
  contentTypeMeta,
  errorMessage,
  formatDate,
  isContentStatus,
  isMovie,
  mediaUrl,
  videoFormatMeta,
  type ContentListSearch,
  type ContentRow,
  type ContentType,
} from "@/lib/content";
import { unwrap } from "@/lib/query";
import { LevelBadge } from "@/components/membership/level-badge";
import { levelsQuery } from "@/lib/membership";
import { ContentFormDialog, type ContentFormValues } from "./content-form-dialog";
import { TagManagerDialog } from "./tag-manager-dialog";

const statusFilterItems = [
  { value: "all", label: "全部状态" },
  ...contentStatusItems,
];

export function ContentList({
  type,
  search,
  onSearchChange,
}: {
  type: ContentType;
  search: ContentListSearch;
  onSearchChange: (search: ContentListSearch) => void;
}) {
  const meta = contentTypeMeta[type];
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data, isPending, isError, error } = useQuery({
    ...contentListQuery(type, search),
    placeholderData: keepPreviousData,
  });
  const { data: levels = [] } = useQuery(levelsQuery);
  const [createOpen, setCreateOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [editing, setEditing] = useState<ContentRow>();
  const [deleting, setDeleting] = useState<ContentRow>();

  const page = search.page ?? 1;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  // Saving content may create tags and changes tag usage counts.
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["contents", type] }),
      queryClient.invalidateQueries({ queryKey: ["tags", type] }),
    ]);

  async function create(values: ContentFormValues) {
    try {
      const row = await unwrap(api.admin.contents.post({ type, ...values }));
      toast.success(`已创建${meta.label}`);
      await invalidate();
      await navigate({ to: `${meta.path}/$id`, params: { id: row.id } });
    } catch (err) {
      toast.error(errorMessage(err));
      throw err;
    }
  }

  async function update(id: string, values: ContentFormValues) {
    try {
      await unwrap(api.admin.contents({ id }).patch(values));
      toast.success("已保存");
      await Promise.all([invalidate(), queryClient.invalidateQueries({ queryKey: ["content", id] })]);
    } catch (err) {
      toast.error(errorMessage(err));
      throw err;
    }
  }

  const remove = useMutation({
    mutationFn: (id: string) => unwrap(api.admin.contents({ id }).delete()),
    onSuccess: () => {
      toast.success("已删除");
      return invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("q");
    const q = typeof value === "string" ? value.trim() : "";
    onSearchChange({ ...search, q: q || undefined, page: undefined });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{meta.label}管理</CardTitle>
        <CardDescription>
          共 {data?.total ?? "…"} 部{meta.label}，资源文件来自 R2 存储桶
        </CardDescription>
        <CardAction className="flex gap-2">
          <Button variant="outline" onClick={() => setTagsOpen(true)}>
            <TagsIcon data-icon="inline-start" />
            标签管理
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            新建{meta.label}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={submitSearch} className="w-full max-w-xs">
            <InputGroup>
              <InputGroupInput
                key={search.q ?? ""}
                name="q"
                placeholder="搜索标题，回车确认"
                defaultValue={search.q}
              />
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
            </InputGroup>
          </form>
          <Select
            items={statusFilterItems}
            value={search.status ?? "all"}
            onValueChange={(value) =>
              onSearchChange({
                ...search,
                status: isContentStatus(value) ? value : undefined,
                page: undefined,
              })
            }
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {statusFilterItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        {isPending ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : isError ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>加载失败</EmptyTitle>
              <EmptyDescription>{errorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : !data.items.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <meta.icon />
              </EmptyMedia>
              <EmptyTitle>暂无{meta.label}</EmptyTitle>
              <EmptyDescription>
                {search.q || search.status ? "没有符合筛选条件的内容" : `创建第一部${meta.label}`}
              </EmptyDescription>
            </EmptyHeader>
            {!search.q && !search.status && (
              <EmptyContent>
                <Button onClick={() => setCreateOpen(true)}>
                  <PlusIcon data-icon="inline-start" />
                  新建{meta.label}
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">封面</TableHead>
                <TableHead>标题</TableHead>
                <TableHead className="hidden lg:table-cell">标签</TableHead>
                <TableHead className="w-24">{meta.item}</TableHead>
                <TableHead className="hidden w-40 xl:table-cell">互动</TableHead>
                <TableHead className="w-24">状态</TableHead>
                <TableHead className="hidden w-44 md:table-cell">更新时间</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    {row.coverKey ? (
                      <img
                        src={mediaUrl(row.coverKey)}
                        alt=""
                        loading="lazy"
                        className="h-14 w-10 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <meta.icon className="size-4" />
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="max-w-0">
                    <Link
                      to={`${meta.path}/$id`}
                      params={{ id: row.id }}
                      className="block truncate font-medium hover:underline"
                    >
                      {row.title}
                    </Link>
                    {row.author && (
                      <div className="truncate text-xs text-muted-foreground">{row.author}</div>
                    )}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {row.tags.map((tag) => (
                        <Badge key={tag} variant="outline">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {isMovie(row) ? videoFormatMeta.movie.label : `${row.itemCount} ${meta.unit}`}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                      <span className="flex items-center gap-1" title="点赞">
                        <HeartIcon className="size-3.5" />
                        {row.stats.likeCount}
                      </span>
                      <span className="flex items-center gap-1" title="收藏">
                        <StarIcon className="size-3.5" />
                        {row.stats.favoriteCount}
                      </span>
                      <span className="flex items-center gap-1" title="评论">
                        <MessageSquareIcon className="size-3.5" />
                        {row.stats.commentCount}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={contentStatusMeta[row.status].variant}>
                        {contentStatusMeta[row.status].label}
                      </Badge>
                      {(() => {
                        const level = levels.find(
                          (item) => item.id === row.levelId,
                        );
                        return (
                          level &&
                          level.rank > 0 && <LevelBadge level={level} />
                        );
                      })()}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatDate(row.updatedAt)}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={<Button variant="ghost" size="icon-sm" aria-label="更多操作" />}
                      >
                        <MoreHorizontalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuGroup>
                          <DropdownMenuItem
                            onClick={() => navigate({ to: `${meta.path}/$id`, params: { id: row.id } })}
                          >
                            <meta.icon />
                            管理{meta.item}
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setEditing(row)}>
                            <PencilIcon />
                            编辑信息
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                        <DropdownMenuSeparator />
                        <DropdownMenuGroup>
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(row)}>
                            <Trash2Icon />
                            删除
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {totalPages > 1 && (
        <CardFooter>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  text="上一页"
                  aria-disabled={page <= 1}
                  className={page <= 1 ? "pointer-events-none opacity-50" : undefined}
                  onClick={() => onSearchChange({ ...search, page: page - 1 })}
                />
              </PaginationItem>
              <PaginationItem>
                <span className="px-3 text-sm text-muted-foreground">
                  {page} / {totalPages}
                </span>
              </PaginationItem>
              <PaginationItem>
                <PaginationNext
                  text="下一页"
                  aria-disabled={page >= totalPages}
                  className={page >= totalPages ? "pointer-events-none opacity-50" : undefined}
                  onClick={() => onSearchChange({ ...search, page: page + 1 })}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </CardFooter>
      )}

      <TagManagerDialog type={type} open={tagsOpen} onOpenChange={setTagsOpen} />
      <ContentFormDialog type={type} open={createOpen} onOpenChange={setCreateOpen} onSubmit={create} />
      <ContentFormDialog
        type={type}
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(undefined)}
        initial={editing}
        onSubmit={(values) => update(editing!.id, values)}
      />
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{deleting?.title}」？</AlertDialogTitle>
            <AlertDialogDescription>
              将同时删除其全部{meta.item}记录。R2 中的文件不会被删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove.mutate(deleting.id);
                setDeleting(undefined);
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
