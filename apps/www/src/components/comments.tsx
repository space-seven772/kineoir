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
import { Avatar, AvatarFallback } from "@kineoir/ui/components/avatar";
import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { toast } from "@kineoir/ui/components/sonner";
import { Spinner } from "@kineoir/ui/components/spinner";
import { Textarea } from "@kineoir/ui/components/textarea";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@kineoir/ui/components/toggle-group";
import { cn } from "@kineoir/ui/lib/utils";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  MessageCircleIcon,
  Trash2Icon,
} from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { api } from "@/lib/api";
import { formatCount } from "@/lib/content";
import {
  commentsQuery,
  errorMessage,
  interactionsQuery,
  meQuery,
  repliesQuery,
  unwrap,
  type CommentReply,
  type CommentThread,
} from "@/lib/query";
import { formatRelative } from "@/lib/watch";

const MAX_LENGTH = 1000;
// Matches the API's reply preview size per thread.
const REPLY_PREVIEW = 3;

type Episode = { id: string; title: string };
type Target = { parentId: string; name: string };

export function CommentSection({
  contentId,
  itemId,
  items = [],
  className,
  id = "comments",
}: {
  contentId: string;
  /** Current episode/chapter: new comments attach to it, and the list can be filtered to it. */
  itemId?: string;
  /** Episodes/chapters, used to label comments with where they were posted. */
  items?: Episode[];
  className?: string;
  id?: string;
}) {
  const [scope, setScope] = useState<"item" | "all">(
    itemId && items.length > 1 ? "item" : "all",
  );
  const filterItemId = scope === "item" ? itemId : undefined;
  const { data: stats } = useQuery(interactionsQuery(contentId));
  const comments = useInfiniteQuery(commentsQuery(contentId, filterItemId));
  const threads = comments.data?.pages.flatMap((page) => page.items) ?? [];
  const titles = new Map(items.map((item) => [item.id, item.title]));

  return (
    <section
      id={id}
      className={cn("flex scroll-mt-20 flex-col gap-5", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-baseline gap-2 font-heading text-xl font-semibold">
          评论
          <span className="text-sm font-normal text-muted-foreground">
            {formatCount(stats?.commentCount ?? 0)}
          </span>
        </h2>
        {itemId && items.length > 1 && (
          <ToggleGroup
            variant="outline"
            size="sm"
            value={[scope]}
            onValueChange={([value]) => {
              if (value === "item" || value === "all") setScope(value);
            }}
          >
            <ToggleGroupItem value="item">本集</ToggleGroupItem>
            <ToggleGroupItem value="all">全部</ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>

      <Composer contentId={contentId} itemId={itemId} />

      {comments.isLoading ? (
        <CommentsSkeleton />
      ) : comments.isError ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          评论加载失败，
          <button
            type="button"
            className="underline underline-offset-4"
            onClick={() => comments.refetch()}
          >
            重试
          </button>
        </p>
      ) : threads.length ? (
        <ul className="flex flex-col divide-y">
          {threads.map((thread) => (
            <li key={thread.id} className="py-4 first:pt-0">
              <Thread
                contentId={contentId}
                thread={thread}
                episode={
                  scope === "all" && items.length > 1 && thread.itemId
                    ? titles.get(thread.itemId)
                    : undefined
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
          <MessageCircleIcon className="size-8 opacity-50" />
          <p className="text-sm">还没有评论，来抢沙发吧</p>
        </div>
      )}

      {comments.hasNextPage && (
        <Button
          variant="ghost"
          className="self-center"
          onClick={() => comments.fetchNextPage()}
          disabled={comments.isFetchingNextPage}
        >
          {comments.isFetchingNextPage && <Spinner data-icon="inline-start" />}
          加载更多评论
        </Button>
      )}
    </section>
  );
}

function useInvalidateComments(contentId: string) {
  const queryClient = useQueryClient();
  return (threadId?: string) =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["content", contentId, "comments"],
      }),
      queryClient.invalidateQueries(interactionsQuery(contentId)),
      threadId &&
        queryClient.invalidateQueries({
          queryKey: repliesQuery(threadId).queryKey,
        }),
    ]);
}

function Composer({
  contentId,
  itemId,
  target,
  threadId,
  autoFocus,
  onDone,
  onPosted,
}: {
  contentId: string;
  itemId?: string;
  target?: Target;
  /** Top-level comment the reply belongs to, to refresh its replies. */
  threadId?: string;
  autoFocus?: boolean;
  onDone?: () => void;
  onPosted?: () => void;
}) {
  const { data: user } = useQuery(meQuery);
  const location = useLocation();
  const [body, setBody] = useState("");
  const [focused, setFocused] = useState(false);
  const invalidate = useInvalidateComments(contentId);

  const post = useMutation({
    mutationFn: (text: string) =>
      unwrap(
        api.contents({ id: contentId }).comments.post({
          body: text,
          parentId: target?.parentId,
          itemId: target ? undefined : itemId,
        }),
      ),
    onSuccess: async () => {
      setBody("");
      setFocused(false);
      toast.success(target ? "回复成功" : "评论成功");
      await invalidate(threadId);
      onPosted?.();
      onDone?.();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  if (!user || user.isAnonymous) {
    const redirect = location.href;
    return (
      <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-dashed p-4 text-sm sm:flex-row">
        <p className="text-muted-foreground">
          {target ? "登录后即可回复" : "登录后即可发表评论，和大家一起讨论"}
        </p>
        <div className="flex gap-2">
          <Button
            size="sm"
            render={<Link to="/login" search={{ redirect }} />}
            nativeButton={false}
          >
            登录
          </Button>
          <Button
            size="sm"
            variant="outline"
            render={<Link to="/register" search={{ redirect }} />}
            nativeButton={false}
          >
            注册
          </Button>
        </div>
      </div>
    );
  }

  const text = body.trim();
  const submit = () => {
    if (text && !post.isPending) post.mutate(text);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
    if (event.key === "Escape" && target) onDone?.();
  };
  const expanded = focused || !!body || !!target;

  return (
    <form
      className="flex gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <UserAvatar name={user.name} size={target ? "sm" : "default"} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={onKeyDown}
          maxLength={MAX_LENGTH}
          autoFocus={autoFocus}
          rows={expanded ? 3 : 1}
          aria-label={target ? `回复 ${target.name}` : "发表评论"}
          placeholder={target ? `回复 @${target.name}` : "发一条友善的评论吧～"}
          className="min-h-0 resize-none"
        />
        {expanded && (
          <div className="flex items-center justify-end gap-2">
            <span
              className={cn(
                "mr-auto text-xs text-muted-foreground tabular-nums",
                body.length >= MAX_LENGTH && "text-destructive",
              )}
            >
              {body.length}/{MAX_LENGTH}
              <span className="ml-2 hidden sm:inline">⌘/Ctrl + Enter 发送</span>
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setBody("");
                setFocused(false);
                onDone?.();
              }}
            >
              取消
            </Button>
            <Button type="submit" size="sm" disabled={!text || post.isPending}>
              {post.isPending && <Spinner data-icon="inline-start" />}
              {target ? "回复" : "发布"}
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}

function Thread({
  contentId,
  thread,
  episode,
}: {
  contentId: string;
  thread: CommentThread;
  episode?: string;
}) {
  const [target, setTarget] = useState<Target>();
  const [expanded, setExpanded] = useState(false);
  const replies = useInfiniteQuery({
    ...repliesQuery(thread.id),
    enabled: expanded,
  });
  const shown = expanded
    ? (replies.data?.pages.flatMap((page) => page.items) ?? thread.replies)
    : thread.replies;
  const hidden = thread.replyCount - thread.replies.length;
  const composerRef = useRef<HTMLDivElement>(null);

  const reply = (comment: CommentThread | CommentReply) => {
    if (!comment.user) return;
    setTarget({ parentId: comment.id, name: comment.user.name });
    requestAnimationFrame(() =>
      composerRef.current?.scrollIntoView({ block: "nearest" }),
    );
  };

  return (
    <div className="flex gap-3">
      <UserAvatar name={thread.user?.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <CommentBody
          contentId={contentId}
          comment={thread}
          threadId={thread.id}
          episode={episode}
          onReply={() => reply(thread)}
        />

        {shown.length > 0 && (
          <ul className="flex flex-col gap-3 rounded-2xl bg-muted/50 p-3">
            {shown.map((item) => (
              <li key={item.id} className="flex gap-2.5">
                <UserAvatar name={item.user?.name} size="sm" />
                <CommentBody
                  contentId={contentId}
                  comment={item}
                  threadId={thread.id}
                  onReply={() => reply(item)}
                  compact
                />
              </li>
            ))}
            {(hidden > 0 || expanded) && (
              <li>
                {expanded && replies.hasNextPage ? (
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => replies.fetchNextPage()}
                    disabled={replies.isFetchingNextPage}
                  >
                    加载更多回复
                    <ChevronDownIcon data-icon="inline-end" />
                  </Button>
                ) : (
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => setExpanded((value) => !value)}
                  >
                    {expanded && !replies.isFetching ? (
                      <>
                        收起回复
                        <ChevronUpIcon data-icon="inline-end" />
                      </>
                    ) : (
                      <>
                        {replies.isFetching && (
                          <Spinner data-icon="inline-start" />
                        )}
                        查看全部 {thread.replyCount} 条回复
                        <ChevronDownIcon data-icon="inline-end" />
                      </>
                    )}
                  </Button>
                )}
              </li>
            )}
          </ul>
        )}

        {target && (
          <div ref={composerRef}>
            <Composer
              key={target.parentId}
              contentId={contentId}
              target={target}
              threadId={thread.id}
              autoFocus
              onDone={() => setTarget(undefined)}
              // The preview shows only the oldest replies; expand so the new one is visible.
              onPosted={() =>
                thread.replyCount >= REPLY_PREVIEW && setExpanded(true)
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

function CommentBody({
  contentId,
  comment,
  threadId,
  episode,
  onReply,
  compact,
}: {
  contentId: string;
  comment: CommentThread | CommentReply;
  threadId: string;
  episode?: string;
  onReply: () => void;
  compact?: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  const invalidate = useInvalidateComments(contentId);
  const remove = useMutation({
    mutationFn: () => unwrap(api.comments({ id: comment.id }).delete()),
    onSuccess: async () => {
      toast.success("评论已删除");
      await invalidate(threadId);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  if (!comment.user || comment.body === null)
    return (
      <p className="py-1 text-sm text-muted-foreground italic">该评论已删除</p>
    );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        <span
          className={cn(
            "font-medium text-foreground",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {comment.user.name}
        </span>
        {comment.mine && (
          <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
            我
          </Badge>
        )}
        <time dateTime={new Date(comment.createdAt).toISOString()}>
          {formatRelative(comment.createdAt)}
        </time>
        {episode && (
          <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
            {episode}
          </Badge>
        )}
      </div>
      <p
        className={cn(
          "text-sm leading-relaxed break-words whitespace-pre-wrap",
          compact && "text-[13px]",
        )}
      >
        {comment.replyTo && (
          <span className="mr-1 text-primary">@{comment.replyTo.name}</span>
        )}
        {comment.body}
      </p>
      <div className="-ml-2 flex items-center gap-1">
        <Button
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={onReply}
        >
          <MessageCircleIcon data-icon="inline-start" />
          回复
        </Button>
        {comment.mine && (
          <Button
            variant="ghost"
            size="xs"
            className="text-muted-foreground hover:text-destructive"
            onClick={() => setConfirming(true)}
            disabled={remove.isPending}
          >
            <Trash2Icon data-icon="inline-start" />
            删除
          </Button>
        )}
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这条评论？</AlertDialogTitle>
            <AlertDialogDescription>删除后无法恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                remove.mutate();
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

function UserAvatar({
  name,
  size = "default",
}: {
  name?: string;
  size?: "default" | "sm";
}) {
  return (
    <Avatar size={size} className="mt-0.5">
      <AvatarFallback className={cn(size === "sm" && "text-[10px]")}>
        {name ? name.slice(0, 1).toUpperCase() : "?"}
      </AvatarFallback>
    </Avatar>
  );
}

function CommentsSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex gap-3">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
