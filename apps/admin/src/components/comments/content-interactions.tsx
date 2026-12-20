import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import { toast } from "@kineoir/ui/components/sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  HeartIcon,
  MessageSquareIcon,
  RefreshCwIcon,
  Share2Icon,
  StarIcon,
} from "lucide-react";
import { useState } from "react";
import { CommentTable } from "@/components/comments/comment-table";
import { api } from "@/lib/api";
import { shareChannelLabels, type CommentListSearch } from "@/lib/comments";
import {
  errorMessage,
  type ContentDetail,
  type ContentType,
} from "@/lib/content";
import { unwrap } from "@/lib/query";

export function ContentInteractions({
  type,
  id,
  stats,
}: {
  type: ContentType;
  id: string;
  stats: ContentDetail["stats"];
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState<CommentListSearch>({});

  const recount = useMutation({
    mutationFn: () => unwrap(api.admin.contents({ id }).stats.recount.post()),
    onSuccess: () => {
      toast.success("已重新统计");
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["content", id] }),
        queryClient.invalidateQueries({ queryKey: ["contents", type] }),
      ]);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const metrics = [
    { label: "点赞", value: stats.likeCount, icon: HeartIcon },
    { label: "收藏", value: stats.favoriteCount, icon: StarIcon },
    { label: "评论", value: stats.commentCount, icon: MessageSquareIcon },
    { label: "分享", value: stats.shareCount, icon: Share2Icon },
  ];

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>互动数据</CardTitle>
          <CardDescription>
            计数由数据库触发器实时维护，评论数仅含正常显示的评论
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              disabled={recount.isPending}
              onClick={() => recount.mutate()}
            >
              <RefreshCwIcon data-icon="inline-start" />
              重新统计
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="flex items-center gap-3 rounded-xl border p-3"
              >
                <metric.icon className="size-4 text-muted-foreground" />
                <div className="flex flex-col">
                  <span className="text-xs text-muted-foreground">
                    {metric.label}
                  </span>
                  <span className="text-lg font-semibold tabular-nums">
                    {metric.value.toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {stats.shares.length > 0 && (
            <p className="text-sm text-muted-foreground">
              分享渠道：
              {stats.shares
                .map(
                  (share) =>
                    `${shareChannelLabels[share.channel]} ${share.count}`,
                )
                .join(" · ")}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>评论</CardTitle>
          <CardDescription>隐藏的评论对用户不可见，可随时恢复</CardDescription>
        </CardHeader>
        <CardContent>
          <CommentTable
            contentId={id}
            search={search}
            onSearchChange={setSearch}
          />
        </CardContent>
      </Card>
    </>
  );
}
