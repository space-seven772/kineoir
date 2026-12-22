import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  AudioLinesIcon,
  CheckIcon,
  HeartIcon,
  LockIcon,
  RepeatIcon,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Cover, type ContentSummary } from "@/components/content-card";
import { VipBadge } from "@/components/membership";
import {
  countLabel,
  formatCount,
  mediaUrl,
  sectionByType,
  type ContentType,
} from "@/lib/content";
import { latestQuery } from "@/lib/query";
import { getAllProgress, isFinished } from "@/lib/watch";

type Episode = {
  id: string;
  title: string;
  coverKey?: string | null;
  /** Membership access (see the catalog API); absent = free. */
  free?: boolean;
  locked?: boolean;
};

/** Corner tag for members-only episodes: a lock when the viewer can't watch it, "VIP" otherwise. */
export function EpisodeAccessTag({
  item,
  className,
}: {
  item: Pick<Episode, "free" | "locked">;
  className?: string;
}) {
  if (item.free !== false) return null;
  return (
    <span
      className={cn(
        "pointer-events-none flex items-center gap-0.5 rounded-bl-lg bg-amber-500 px-1 text-[9px] leading-3.5 font-bold text-white",
        className,
      )}
    >
      {item.locked && <LockIcon className="size-2.5" />}
      VIP
    </span>
  );
}

const PAGE_SIZE = 50;
// Titles like "1", "第1集", "EP01" carry no information beyond the number: show a compact grid.
export const NUMERIC_TITLE = /^(第\s*)?(ep\.?\s*)?\d+\s*[集话章]?$/i;

export function EpisodePanel({
  contentId,
  type,
  items,
  currentId,
  fallbackCover,
  autoNext,
  onAutoNextChange,
  className,
}: {
  contentId: string;
  type: ContentType;
  items: Episode[];
  currentId: string;
  /** Content cover, shown for episodes without their own cover in thumbnail mode. */
  fallbackCover?: string | null;
  autoNext: boolean;
  onAutoNextChange: (value: boolean) => void;
  className?: string;
}) {
  const index = items.findIndex((item) => item.id === currentId);
  const [range, setRange] = useState(
    Math.max(0, Math.floor(index / PAGE_SIZE)),
  );
  const listRef = useRef<HTMLDivElement>(null);
  // Re-read on episode change so the episode just left shows its progress.
  const progress = useMemo(() => getAllProgress(), [currentId]);
  const section = sectionByType(type);
  // Any episode cover switches to a thumbnail list; otherwise numeric titles get a compact grid.
  const thumbs = items.some((item) => item.coverKey);
  const grid =
    !thumbs &&
    (type === "drama" || items.every((item) => NUMERIC_TITLE.test(item.title)));
  const ranges = Math.ceil(items.length / PAGE_SIZE);
  const visible = items.slice(range * PAGE_SIZE, (range + 1) * PAGE_SIZE);

  // Keep the current episode in view inside the list without scrolling the page.
  useLayoutEffect(() => {
    setRange(Math.max(0, Math.floor(index / PAGE_SIZE)));
  }, [index]);
  useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>("[aria-current=page]");
    if (!list || !current) return;
    const top = current.offsetTop;
    if (
      top < list.scrollTop ||
      top + current.offsetHeight > list.scrollTop + list.clientHeight
    )
      list.scrollTop = top - list.clientHeight / 2 + current.offsetHeight / 2;
  }, [currentId, range]);

  return (
    <section
      className={cn(
        "flex flex-col gap-3 rounded-2xl border bg-card p-4",
        className,
      )}
      aria-label="选集"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-baseline gap-2 font-heading text-base font-semibold">
          选集
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {index + 1}/{items.length}
            {section.unit}
          </span>
        </h2>
        <Button
          size="xs"
          variant={autoNext ? "secondary" : "ghost"}
          aria-pressed={autoNext}
          onClick={() => onAutoNextChange(!autoNext)}
          className={cn(!autoNext && "text-muted-foreground")}
        >
          <RepeatIcon data-icon="inline-start" />
          自动连播{autoNext ? "开" : "关"}
        </Button>
      </div>

      {ranges > 1 && (
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {Array.from({ length: ranges }, (_, page) => (
            <Button
              key={page}
              size="xs"
              variant={page === range ? "secondary" : "ghost"}
              onClick={() => setRange(page)}
              className="shrink-0 tabular-nums"
            >
              {page * PAGE_SIZE + 1}-
              {Math.min(items.length, (page + 1) * PAGE_SIZE)}
            </Button>
          ))}
        </div>
      )}

      <div
        ref={listRef}
        className={cn(
          "relative -mx-1 max-h-80 overflow-y-auto overscroll-contain px-1 xl:max-h-[min(28rem,50svh)]",
          grid
            ? "grid grid-cols-5 content-start gap-2 sm:grid-cols-8 xl:grid-cols-5"
            : "flex flex-col gap-1",
        )}
      >
        {visible.map((item, offset) => {
          const number = range * PAGE_SIZE + offset + 1;
          const current = item.id === currentId;
          const watched = progress[item.id];
          const done = isFinished(watched);
          const percent = watched
            ? Math.min(100, (watched.time / watched.duration) * 100)
            : 0;
          return grid ? (
            <Link
              key={item.id}
              to="/content/$id/$itemId"
              params={{ id: contentId, itemId: item.id }}
              replace
              aria-current={current ? "page" : undefined}
              title={item.title}
              className={cn(
                "relative flex h-10 items-center justify-center overflow-hidden rounded-xl bg-muted text-sm font-medium tabular-nums transition-colors hover:bg-accent",
                current &&
                  "bg-primary text-primary-foreground hover:bg-primary",
                !current && done && "text-muted-foreground",
              )}
            >
              {current ? (
                <AudioLinesIcon className="size-4 animate-pulse" />
              ) : (
                number
              )}
              {!current && percent > 0 && (
                <span
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-primary/60"
                  style={{ width: `${percent}%` }}
                />
              )}
              <EpisodeAccessTag
                item={item}
                className="absolute top-0 right-0"
              />
            </Link>
          ) : (
            <Link
              key={item.id}
              to="/content/$id/$itemId"
              params={{ id: contentId, itemId: item.id }}
              replace
              aria-current={current ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-muted",
                current &&
                  "bg-primary/10 font-medium text-primary hover:bg-primary/10",
              )}
            >
              {thumbs ? (
                <EpisodeThumb
                  coverKey={item.coverKey ?? fallbackCover}
                  portrait={type === "drama"}
                  number={number}
                  current={current}
                  percent={current ? 0 : percent}
                />
              ) : (
                <span className="w-6 shrink-0 text-xs text-muted-foreground tabular-nums">
                  {current ? (
                    <AudioLinesIcon className="size-4 animate-pulse text-primary" />
                  ) : (
                    String(number).padStart(2, "0")
                  )}
                </span>
              )}
              <span
                className={cn(
                  "min-w-0 flex-1",
                  thumbs ? "line-clamp-2" : "truncate",
                  !current && done && "text-muted-foreground",
                )}
              >
                {item.title}
              </span>
              {!current && done && (
                <CheckIcon className="size-3.5 shrink-0 text-muted-foreground" />
              )}
              {!thumbs && !current && !done && percent > 0 && (
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {Math.round(percent)}%
                </span>
              )}
              <EpisodeAccessTag
                item={item}
                className="shrink-0 rounded-md py-0.5"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function EpisodeThumb({
  coverKey,
  portrait,
  number,
  current,
  percent,
}: {
  coverKey?: string | null;
  portrait: boolean;
  number: number;
  current: boolean;
  percent: number;
}) {
  return (
    <span
      className={cn(
        "relative shrink-0 overflow-hidden rounded-lg bg-muted",
        portrait ? "aspect-[3/4] w-12" : "aspect-video w-28",
      )}
    >
      {coverKey && (
        <img
          src={mediaUrl(coverKey)}
          alt=""
          loading="lazy"
          className="size-full object-cover"
        />
      )}
      {current ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
          <AudioLinesIcon className="size-4 animate-pulse" />
        </span>
      ) : (
        <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1 text-[10px] font-medium text-white tabular-nums">
          {number}
        </span>
      )}
      {percent > 0 && (
        <span
          className="absolute bottom-0 left-0 h-0.5 bg-primary"
          style={{ width: `${percent}%` }}
        />
      )}
    </span>
  );
}

export function Recommendations({
  contentId,
  type,
  className,
}: {
  contentId: string;
  type: ContentType;
  className?: string;
}) {
  const { data, isLoading } = useQuery(latestQuery(type, 12));
  const items = (data?.items ?? [])
    .filter((item) => item.id !== contentId)
    .slice(0, 10);
  if (!isLoading && !items.length) return null;

  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <h2 className="font-heading text-base font-semibold">更多推荐</h2>
      <ul className="flex flex-col gap-3">
        {isLoading
          ? Array.from({ length: 4 }, (_, index) => (
              <li key={index} className="flex gap-3">
                <Skeleton
                  className={cn(
                    "shrink-0 rounded-xl",
                    type === "video"
                      ? "aspect-video w-40"
                      : "aspect-[3/4] w-20",
                  )}
                />
                <div className="flex flex-1 flex-col gap-2 py-1">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </li>
            ))
          : items.map((item) => (
              <RecommendationItem key={item.id} item={item} />
            ))}
      </ul>
    </section>
  );
}

function RecommendationItem({ item }: { item: ContentSummary }) {
  const section = sectionByType(item.type);
  return (
    <li>
      <Link
        to="/content/$id"
        params={{ id: item.id }}
        className="group flex gap-3 rounded-xl"
      >
        <Cover
          {...item}
          className={cn("shrink-0", item.type === "video" ? "w-40" : "w-20")}
        >
          {item.level && item.level.rank > 0 && (
            <VipBadge level={item.level} className="absolute top-1 left-1" />
          )}
        </Cover>
        <div className="flex min-w-0 flex-col gap-1 py-0.5">
          <p className="line-clamp-2 text-sm font-medium group-hover:text-primary">
            {item.title}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {item.author || section.label}
            {countLabel(item) && ` · ${countLabel(item)}`}
          </p>
          {item.stats && (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <HeartIcon className="size-3" />
              {formatCount(item.stats.likeCount)}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}
