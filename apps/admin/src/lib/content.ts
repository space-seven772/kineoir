import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import {
  BookOpenIcon,
  ClapperboardIcon,
  FilmIcon,
  ImagesIcon,
  type LucideIcon,
} from "lucide-react";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/query";

export type ContentType = "video" | "comic" | "novel" | "drama";
export type ContentStatus = "draft" | "published" | "archived";
export type MediaKind = "video" | "image" | "text";
export type VideoFormat = "series" | "movie";

export const videoFormatMeta: Record<VideoFormat, { label: string; description: string }> = {
  series: { label: "剧集", description: "包含多集，每集可单独设置封面" },
  movie: { label: "电影", description: "只有一个视频文件" },
};

export const isMovie = (content: { type: ContentType; format?: VideoFormat | null }) =>
  content.type === "video" && content.format === "movie";

// Episodes of video-kind series (videos and short dramas) can carry their own cover.
export const hasItemCovers = (content: { type: ContentType; format?: VideoFormat | null }) =>
  contentTypeMeta[content.type].sourceKind === "video" && !isMovie(content);

const fetchContentDetail = (id: string) =>
  unwrap(api.admin.contents({ id }).get());
const fetchContentList = (query: { type: ContentType } & ContentListSearch) =>
  unwrap(api.admin.contents.get({ query: { pageSize: 20, ...query } }));

export type ContentDetail = Awaited<ReturnType<typeof fetchContentDetail>>;
export type ContentRow = Awaited<
  ReturnType<typeof fetchContentList>
>["items"][number];
export type ContentItem = ContentDetail["items"][number];

export const contentTypeMeta: Record<
  ContentType,
  {
    label: string;
    path: "/videos" | "/comics" | "/novels" | "/dramas";
    icon: LucideIcon;
    item: string;
    unit: string;
    sourceKind: MediaKind;
  }
> = {
  video: {
    label: "视频",
    path: "/videos",
    icon: FilmIcon,
    item: "剧集",
    unit: "集",
    sourceKind: "video",
  },
  comic: {
    label: "漫画",
    path: "/comics",
    icon: ImagesIcon,
    item: "章节",
    unit: "话",
    sourceKind: "image",
  },
  novel: {
    label: "小说",
    path: "/novels",
    icon: BookOpenIcon,
    item: "章节",
    unit: "章",
    sourceKind: "text",
  },
  drama: {
    label: "短剧",
    path: "/dramas",
    icon: ClapperboardIcon,
    item: "剧集",
    unit: "集",
    sourceKind: "video",
  },
};

export const contentStatusMeta: Record<
  ContentStatus,
  { label: string; variant: "default" | "secondary" | "outline" }
> = {
  draft: { label: "草稿", variant: "secondary" },
  published: { label: "已发布", variant: "default" },
  archived: { label: "已下架", variant: "outline" },
};

const contentStatuses: ContentStatus[] = ["draft", "published", "archived"];

export const isContentStatus = (value: unknown): value is ContentStatus =>
  contentStatuses.some((status) => status === value);

export const contentStatusItems = contentStatuses.map((value) => ({
  value,
  label: contentStatusMeta[value].label,
}));

const extensions: [MediaKind, string[]][] = [
  ["video", ["mp4", "m4v", "webm", "mov", "mkv", "m3u8"]],
  ["image", ["jpg", "jpeg", "png", "webp", "gif", "avif"]],
  ["text", ["txt", "md", "html", "htm"]],
];

export function mediaKindOf(key: string): MediaKind | undefined {
  const ext = key.slice(key.lastIndexOf(".") + 1).toLowerCase();
  return extensions.find(([, exts]) => exts.includes(ext))?.[0];
}

// Same-origin preview URL; the session cookie authorizes it.
export const mediaUrl = (key: string) =>
  `/api/admin/storage/file?key=${encodeURIComponent(key)}`;

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

export const formatDate = (value: Date | string) =>
  new Date(value).toLocaleString("zh-CN", { hour12: false });

export function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "value" in error) {
    const { value } = error;
    if (typeof value === "string") return value;
    if (value && typeof value === "object" && "message" in value)
      return String(value.message);
  }
  return error instanceof Error ? error.message : "操作失败";
}

export type ContentListSearch = {
  q?: string;
  status?: ContentStatus;
  page?: number;
};

export function parseContentListSearch(
  search: Record<string, unknown>,
): ContentListSearch {
  const page = Number(search.page);
  return {
    q: typeof search.q === "string" && search.q ? search.q : undefined,
    status: isContentStatus(search.status) ? search.status : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  };
}

export const contentListQuery = (type: ContentType, search: ContentListSearch) =>
  queryOptions({
    queryKey: ["contents", type, search],
    queryFn: () => fetchContentList({ type, ...search }),
  });

export const contentDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ["content", id],
    queryFn: () => fetchContentDetail(id),
  });

const fetchTags = (type: ContentType) =>
  unwrap(api.admin.tags.get({ query: { type } }));
export type TagRow = Awaited<ReturnType<typeof fetchTags>>[number];

export const tagListQuery = (type: ContentType) =>
  queryOptions({
    queryKey: ["tags", type],
    queryFn: () => fetchTags(type),
  });

export const storageListQuery = (prefix: string) =>
  infiniteQueryOptions({
    queryKey: ["storage", prefix],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.admin.storage.get({
          query: { prefix, cursor: pageParam ?? undefined },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.cursor,
  });

export async function uploadFile(key: string, file: File) {
  const res = await fetch(`/api/admin/storage/file?key=${encodeURIComponent(key)}`, {
    method: "PUT",
    body: file,
    headers: { "content-type": file.type || "application/octet-stream" },
    credentials: "include",
  });
  if (!res.ok) throw new Error((await res.text()) || `上传失败 (${res.status})`);
  return (await res.json()) as { key: string; size: number };
}
