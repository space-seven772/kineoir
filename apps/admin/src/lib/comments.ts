import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ContentType } from "@/lib/content";
import { unwrap } from "@/lib/query";

export type CommentStatus = "visible" | "hidden" | "deleted";
export type ShareChannel = "link" | "wechat" | "weibo" | "qq" | "other";

export const commentStatusMeta: Record<
  CommentStatus,
  { label: string; variant: "default" | "secondary" | "outline" }
> = {
  visible: { label: "正常", variant: "default" },
  hidden: { label: "已隐藏", variant: "outline" },
  deleted: { label: "作者已删除", variant: "secondary" },
};

const commentStatuses = Object.keys(commentStatusMeta) as CommentStatus[];

export const isCommentStatus = (value: unknown): value is CommentStatus =>
  commentStatuses.some((status) => status === value);

export const commentStatusItems = commentStatuses.map((value) => ({
  value,
  label: commentStatusMeta[value].label,
}));

export const shareChannelLabels: Record<ShareChannel, string> = {
  link: "复制链接",
  wechat: "微信",
  weibo: "微博",
  qq: "QQ",
  other: "其他",
};

const contentTypes: ContentType[] = ["video", "comic", "novel", "drama"];

export type CommentListSearch = {
  type?: ContentType;
  status?: CommentStatus;
  q?: string;
  page?: number;
};

export function parseCommentListSearch(
  search: Record<string, unknown>,
): CommentListSearch {
  const page = Number(search.page);
  return {
    type: contentTypes.find((type) => type === search.type),
    status: isCommentStatus(search.status) ? search.status : undefined,
    q: typeof search.q === "string" && search.q ? search.q : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  };
}

type CommentListQuery = CommentListSearch & { contentId?: string };

const fetchComments = (query: CommentListQuery) =>
  unwrap(api.admin.comments.get({ query: { pageSize: 20, ...query } }));

export type CommentRow = Awaited<
  ReturnType<typeof fetchComments>
>["items"][number];

export const commentListQuery = (query: CommentListQuery) =>
  queryOptions({
    queryKey: ["comments", query],
    queryFn: () => fetchComments(query),
  });
