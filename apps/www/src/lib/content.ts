import {
  BookImageIcon,
  BookOpenTextIcon,
  FilmIcon,
  TvMinimalPlayIcon,
} from "lucide-react";

export const sections = [
  { type: "video", path: "videos", label: "视频", unit: "集", icon: FilmIcon },
  {
    type: "comic",
    path: "comics",
    label: "漫画",
    unit: "话",
    icon: BookImageIcon,
  },
  {
    type: "novel",
    path: "novels",
    label: "小说",
    unit: "章",
    icon: BookOpenTextIcon,
  },
  {
    type: "drama",
    path: "dramas",
    label: "短剧",
    unit: "集",
    icon: TvMinimalPlayIcon,
  },
] as const;

export type Section = (typeof sections)[number];
export type ContentType = Section["type"];

export const sectionByType = (type: ContentType) =>
  sections.find((section) => section.type === type)!;
export const sectionByPath = (path: string) =>
  sections.find((section) => section.path === path);

// `?tag=` on section list pages.
export const validateSectionSearch = (
  search: Record<string, unknown>,
): { tag?: string } => ({
  tag: typeof search.tag === "string" && search.tag ? search.tag : undefined,
});

// Public media is streamed by the api Worker, which only serves keys of published content.
export const mediaUrl = (key: string) =>
  `/api/media?key=${encodeURIComponent(key)}`;

// A movie is a video with a single, untitled-by-number main feature.
export const isMovie = (content: {
  type: ContentType;
  format?: "series" | "movie" | null;
}) => content.type === "video" && content.format === "movie";

// "电影" for movies, "12 集" for anything with episodes/chapters.
export const countLabel = (content: {
  type: ContentType;
  format?: "series" | "movie" | null;
  itemCount?: number;
}) =>
  isMovie(content)
    ? "电影"
    : content.itemCount
      ? `${content.itemCount} ${sectionByType(content.type).unit}`
      : null;

export const isReadable = (type: ContentType) =>
  type === "novel" || type === "comic";

export const startLabel = (type: ContentType) =>
  isReadable(type) ? "开始阅读" : "开始观看";

export const formatCount = (value: number) =>
  value >= 10_000 ? `${(value / 10_000).toFixed(1)}万` : String(value);
