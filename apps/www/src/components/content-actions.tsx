import { Button } from "@kineoir/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@kineoir/ui/components/dropdown-menu";
import { toast } from "@kineoir/ui/components/sonner";
import { cn } from "@kineoir/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ClockIcon,
  HeartIcon,
  LinkIcon,
  MessageCircleIcon,
  Share2Icon,
  SmartphoneIcon,
  StarIcon,
} from "lucide-react";
import { useState, type ComponentProps } from "react";
import { api } from "@/lib/api";
import { formatCount } from "@/lib/content";
import {
  errorMessage,
  favoritesQuery,
  interactionsQuery,
  unwrap,
} from "@/lib/query";
import { formatTime } from "@/lib/watch";

type ShareChannel = "link" | "weibo" | "qq" | "other";

export function ContentActions({
  id,
  title,
  size = "default",
  currentTime,
  onComment,
  className,
}: {
  id: string;
  title: string;
  size?: ComponentProps<typeof Button>["size"];
  /** Playback position, offered as a "share from here" link. */
  currentTime?: () => number | undefined;
  /** Shows a comment-count button that jumps to the comment section. */
  onComment?: () => void;
  className?: string;
}) {
  const queryClient = useQueryClient();
  // Captured when the share menu opens, so the link matches what the viewer saw.
  const [shareTime, setShareTime] = useState<number>();
  const { data: state } = useQuery(interactionsQuery(id));

  const save = (next: NonNullable<typeof state>) =>
    queryClient.setQueryData(interactionsQuery(id).queryKey, next);

  const toggle = useMutation({
    mutationFn: (kind: "like" | "favorite") => {
      const endpoint = api.contents({ id })[kind];
      const on = kind === "like" ? !state?.liked : !state?.favorited;
      return unwrap(on ? endpoint.put() : endpoint.delete());
    },
    // Optimistic: reactions should feel instant; the server state replaces the guess.
    onMutate: (kind) => {
      if (!state) return undefined;
      const on = kind === "like" ? !state.liked : !state.favorited;
      const delta = on ? 1 : -1;
      save(
        kind === "like"
          ? { ...state, liked: on, likeCount: state.likeCount + delta }
          : {
              ...state,
              favorited: on,
              favoriteCount: state.favoriteCount + delta,
            },
      );
      return state;
    },
    onSuccess: (next, kind) => {
      save(next);
      if (kind === "favorite") {
        toast.success(next.favorited ? "已加入收藏" : "已取消收藏");
        void queryClient.invalidateQueries({
          queryKey: favoritesQuery.queryKey,
        });
      }
    },
    onError: (error, _kind, previous) => {
      if (previous) save(previous);
      toast.error(errorMessage(error));
    },
  });

  async function record(channel: ShareChannel) {
    const { data } = await api.contents({ id }).shares.post({ channel });
    if (data) save(data);
  }

  function shareUrl(withTime = false) {
    const url = new URL(window.location.href);
    url.searchParams.delete("t");
    if (withTime && shareTime)
      url.searchParams.set("t", String(Math.floor(shareTime)));
    return url.toString();
  }

  async function copy(withTime = false) {
    try {
      await navigator.clipboard.writeText(shareUrl(withTime));
      toast.success("链接已复制");
    } catch {
      toast.error("复制失败，请手动复制地址栏链接");
      return;
    }
    await record("link");
  }

  async function nativeShare() {
    try {
      await navigator.share({ title, url: shareUrl() });
    } catch {
      return; // Cancelled by the user.
    }
    await record("other");
  }

  function openShare(channel: "weibo" | "qq") {
    const url = encodeURIComponent(shareUrl());
    const text = encodeURIComponent(title);
    const target =
      channel === "weibo"
        ? `https://service.weibo.com/share/share.php?url=${url}&title=${text}`
        : `https://connect.qq.com/widget/shareqq/index.html?url=${url}&title=${text}`;
    window.open(target, "_blank", "noopener,noreferrer,width=640,height=560");
    void record(channel);
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <Button
        size={size}
        variant={state?.liked ? "secondary" : "outline"}
        onClick={() => toggle.mutate("like")}
        disabled={!state || toggle.isPending}
        aria-pressed={!!state?.liked}
        aria-label="点赞"
      >
        <HeartIcon
          data-icon="inline-start"
          className={cn(state?.liked && "fill-current text-rose-500")}
        />
        {state ? formatCount(state.likeCount) : "点赞"}
      </Button>
      <Button
        size={size}
        variant={state?.favorited ? "secondary" : "outline"}
        onClick={() => toggle.mutate("favorite")}
        disabled={!state || toggle.isPending}
        aria-pressed={!!state?.favorited}
      >
        <StarIcon
          data-icon="inline-start"
          className={cn(state?.favorited && "fill-current text-amber-500")}
        />
        {state?.favorited ? "已收藏" : "收藏"}
      </Button>
      {onComment && (
        <Button
          size={size}
          variant="outline"
          onClick={onComment}
          aria-label="评论"
        >
          <MessageCircleIcon data-icon="inline-start" />
          {state ? formatCount(state.commentCount) : "评论"}
        </Button>
      )}
      <DropdownMenu
        onOpenChange={(open) => open && setShareTime(currentTime?.())}
      >
        <DropdownMenuTrigger
          render={<Button size={size} variant="outline" aria-label="分享" />}
        >
          <Share2Icon data-icon="inline-start" />
          {state?.shareCount ? formatCount(state.shareCount) : "分享"}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onClick={() => copy()}>
            <LinkIcon />
            复制链接
          </DropdownMenuItem>
          {!!shareTime && shareTime >= 1 && (
            <DropdownMenuItem onClick={() => copy(true)}>
              <ClockIcon />
              复制当前时间点链接（{formatTime(shareTime)}）
            </DropdownMenuItem>
          )}
          {"share" in navigator && (
            <DropdownMenuItem onClick={nativeShare}>
              <SmartphoneIcon />
              系统分享…
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openShare("weibo")}>
            <span className="flex size-4 items-center justify-center text-xs font-bold text-red-500">
              微
            </span>
            分享到微博
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openShare("qq")}>
            <span className="flex size-4 items-center justify-center text-xs font-bold text-sky-500">
              Q
            </span>
            分享到 QQ
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
