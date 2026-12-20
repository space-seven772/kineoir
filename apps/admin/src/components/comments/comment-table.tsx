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
import {
  Empty,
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
import { toast } from "@kineoir/ui/components/sonner";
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
import { Link } from "@tanstack/react-router";
import {
  EyeIcon,
  EyeOffIcon,
  MessageSquareIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { IconAction } from "@/components/icon-action";
import { api } from "@/lib/api";
import {
  commentListQuery,
  commentStatusItems,
  commentStatusMeta,
  isCommentStatus,
  type CommentListSearch,
  type CommentRow,
} from "@/lib/comments";
import {
  contentTypeMeta,
  errorMessage,
  formatDate,
  type ContentType,
} from "@/lib/content";
import { unwrap } from "@/lib/query";

const statusFilterItems = [
  { value: "all", label: "全部状态" },
  ...commentStatusItems,
];
const typeFilterItems = [
  { value: "all", label: "全部类型" },
  ...Object.entries(contentTypeMeta).map(([value, meta]) => ({
    value,
    label: meta.label,
  })),
];
const isContentType = (value: unknown): value is ContentType =>
  typeof value === "string" && value in contentTypeMeta;

/** Moderation table. With `contentId` it is scoped to one content and hides the content column/filter. */
export function CommentTable({
  contentId,
  search,
  onSearchChange,
}: {
  contentId?: string;
  search: CommentListSearch;
  onSearchChange: (search: CommentListSearch) => void;
}) {
  const queryClient = useQueryClient();
  const { data, isPending, isError, error } = useQuery({
    ...commentListQuery({ ...search, contentId }),
    placeholderData: keepPreviousData,
  });
  const [deleting, setDeleting] = useState<CommentRow>();

  const page = search.page ?? 1;
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  // Moderation changes the comment counters shown on content pages too.
  const invalidate = (row: CommentRow) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["comments"] }),
      queryClient.invalidateQueries({ queryKey: ["content", row.content.id] }),
      queryClient.invalidateQueries({
        queryKey: ["contents", row.content.type],
      }),
    ]);

  const setStatus = useMutation({
    mutationFn: ({
      row,
      status,
    }: {
      row: CommentRow;
      status: "visible" | "hidden";
    }) => unwrap(api.admin.comments({ id: row.id }).patch({ status })),
    onSuccess: (_, { row, status }) => {
      toast.success(status === "hidden" ? "已隐藏" : "已恢复显示");
      return invalidate(row);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: (row: CommentRow) =>
      unwrap(api.admin.comments({ id: row.id }).delete()),
    onSuccess: (_, row) => {
      toast.success("已删除");
      return invalidate(row);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("q");
    const q = typeof value === "string" ? value.trim() : "";
    onSearchChange({ ...search, q: q || undefined, page: undefined });
  }

  const filtered = Boolean(search.q || search.status || search.type);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={submitSearch} className="w-full max-w-xs">
          <InputGroup>
            <InputGroupInput
              key={search.q ?? ""}
              name="q"
              placeholder="搜索评论内容，回车确认"
              defaultValue={search.q}
            />
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
          </InputGroup>
        </form>
        {!contentId && (
          <Select
            items={typeFilterItems}
            value={search.type ?? "all"}
            onValueChange={(value) =>
              onSearchChange({
                ...search,
                type: isContentType(value) ? value : undefined,
                page: undefined,
              })
            }
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {typeFilterItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}
        <Select
          items={statusFilterItems}
          value={search.status ?? "all"}
          onValueChange={(value) =>
            onSearchChange({
              ...search,
              status: isCommentStatus(value) ? value : undefined,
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
        {data && (
          <span className="text-sm text-muted-foreground">
            共 {data.total} 条
          </span>
        )}
      </div>

      {isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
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
              <MessageSquareIcon />
            </EmptyMedia>
            <EmptyTitle>暂无评论</EmptyTitle>
            <EmptyDescription>
              {filtered
                ? "没有符合筛选条件的评论"
                : "用户发表的评论会显示在这里"}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>评论</TableHead>
              {!contentId && (
                <TableHead className="hidden w-48 lg:table-cell">
                  内容
                </TableHead>
              )}
              <TableHead className="hidden w-48 md:table-cell">用户</TableHead>
              <TableHead className="w-24">状态</TableHead>
              <TableHead className="hidden w-44 md:table-cell">时间</TableHead>
              <TableHead className="w-20 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((row) => {
              const meta = contentTypeMeta[row.content.type];
              return (
                <TableRow key={row.id}>
                  <TableCell className="max-w-0">
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      {row.parentId ? (
                        <Badge variant="outline">回复</Badge>
                      ) : row.replyCount > 0 ? (
                        <span>{row.replyCount} 条回复</span>
                      ) : null}
                      {row.replyTo && (
                        <span className="truncate">@{row.replyTo.name}</span>
                      )}
                      {row.item && (
                        <span className="truncate">· {row.item.title}</span>
                      )}
                    </div>
                    <p
                      className="line-clamp-2 text-sm whitespace-pre-wrap"
                      title={row.body}
                    >
                      {row.body}
                    </p>
                  </TableCell>
                  {!contentId && (
                    <TableCell className="hidden max-w-0 lg:table-cell">
                      <Link
                        to={`${meta.path}/$id`}
                        params={{ id: row.content.id }}
                        className="flex items-center gap-1 text-sm hover:underline"
                      >
                        <meta.icon className="size-3.5 shrink-0" />
                        <span className="truncate">{row.content.title}</span>
                      </Link>
                    </TableCell>
                  )}
                  <TableCell className="hidden max-w-0 md:table-cell">
                    <div className="truncate text-sm">{row.user.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {row.user.email}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={commentStatusMeta[row.status].variant}>
                      {commentStatusMeta[row.status].label}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatDate(row.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {row.status === "visible" ? (
                        <IconAction
                          label="隐藏"
                          disabled={setStatus.isPending}
                          onClick={() =>
                            setStatus.mutate({ row, status: "hidden" })
                          }
                        >
                          <EyeOffIcon />
                        </IconAction>
                      ) : row.status === "hidden" ? (
                        <IconAction
                          label="恢复显示"
                          disabled={setStatus.isPending}
                          onClick={() =>
                            setStatus.mutate({ row, status: "visible" })
                          }
                        >
                          <EyeIcon />
                        </IconAction>
                      ) : null}
                      <IconAction
                        label="永久删除"
                        onClick={() => setDeleting(row)}
                      >
                        <Trash2Icon />
                      </IconAction>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {totalPages > 1 && (
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious
                text="上一页"
                aria-disabled={page <= 1}
                className={
                  page <= 1 ? "pointer-events-none opacity-50" : undefined
                }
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
                className={
                  page >= totalPages
                    ? "pointer-events-none opacity-50"
                    : undefined
                }
                onClick={() => onSearchChange({ ...search, page: page + 1 })}
              />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>永久删除这条评论？</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && !deleting.parentId
                ? "其下的全部回复会一并删除，"
                : ""}
              删除后无法恢复。只需对用户隐藏时，请使用「隐藏」。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove.mutate(deleting);
                setDeleting(undefined);
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
