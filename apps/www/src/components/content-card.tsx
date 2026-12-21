import { Avatar, AvatarFallback } from "@kineoir/ui/components/avatar";
import { Badge } from "@kineoir/ui/components/badge";
import { BlurFade } from "@kineoir/ui/components/blur-fade";
import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { Spinner } from "@kineoir/ui/components/spinner";
import { cn } from "@kineoir/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  HeartIcon,
  StarIcon,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { VipBadge } from "@/components/membership";
import {
  countLabel,
  formatCount,
  mediaUrl,
  sectionByType,
  type ContentType,
} from "@/lib/content";

export type ContentSummary = {
  id: string;
  type: ContentType;
  title: string;
  author: string | null;
  coverKey: string | null;
  format?: "series" | "movie" | null;
  itemCount?: number;
  stats?: { likeCount: number; favoriteCount: number };
  /** Required membership level; null/absent = free. */
  level?: { name: string; rank: number; color: string | null } | null;
};

// Videos are landscape; dramas, comics and novels use portrait covers.
const coverAspect = (type: ContentType) =>
  type === "video" ? "aspect-video" : "aspect-[3/4]";

export function Cover({
  type,
  coverKey,
  title,
  className,
  children,
}: Pick<ContentSummary, "type" | "coverKey" | "title"> & {
  className?: string;
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = sectionByType(type).icon;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/5",
        coverAspect(type),
        className,
      )}
    >
      {coverKey && !failed ? (
        <img
          src={mediaUrl(coverKey)}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <Icon className="size-8" />
        </div>
      )}
      {children}
    </div>
  );
}

export function ContentCard({ content }: { content: ContentSummary }) {
  const section = sectionByType(content.type);
  const landscape = content.type === "video";
  return (
    <Link
      to="/content/$id"
      params={{ id: content.id }}
      className="group flex flex-col gap-3"
    >
      <Cover {...content}>
        {content.level && content.level.rank > 0 && (
          <VipBadge level={content.level} className="absolute top-2 left-2" />
        )}
        {countLabel(content) && (
          <Badge
            variant="secondary"
            className="absolute right-2 bottom-2 bg-background/80 backdrop-blur"
          >
            {countLabel(content)}
          </Badge>
        )}
      </Cover>
      <div className="flex min-w-0 gap-2.5">
        {landscape && (
          <Avatar size="sm" className="mt-0.5">
            <AvatarFallback>
              {(content.author ?? content.title).slice(0, 1)}
            </AvatarFallback>
          </Avatar>
        )}
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-semibold">{content.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {content.author || section.label}
          </p>
          {content.stats && (
            <p className="flex items-center gap-2.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <HeartIcon className="size-3" />
                {formatCount(content.stats.likeCount)}
              </span>
              <span className="flex items-center gap-1">
                <StarIcon className="size-3" />
                {formatCount(content.stats.favoriteCount)}
              </span>
            </p>
          )}
        </div>
      </div>
    </Link>
  );
}

const shelfItemWidth = (type: ContentType) =>
  type === "video" ? "w-64 md:w-72" : "w-32 md:w-40";

type ShelfProps = {
  title: string;
  to: "/videos" | "/comics" | "/novels" | "/dramas";
  type: ContentType;
  items: ContentSummary[] | undefined;
  isLoading?: boolean;
};

// A horizontally scrolling row with arrow controls on desktop and swipe on touch.
export function Shelf({ title, to, type, items, isLoading }: ShelfProps) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (direction: 1 | -1) =>
    ref.current?.scrollBy({
      left: direction * ref.current.clientWidth * 0.8,
      behavior: "smooth",
    });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Link
          to={to}
          className="group flex items-center gap-1 font-heading text-xl font-semibold"
        >
          {title}
          <ChevronRightIcon className="size-5 transition-transform group-hover:translate-x-0.5" />
        </Link>
        {!!items?.length && (
          <div className="hidden gap-1 md:flex">
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="上一页"
              onClick={() => scroll(-1)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="下一页"
              onClick={() => scroll(1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        )}
      </div>
      {!isLoading && !items?.length ? (
        <ContentGrid items={items} emptyText={`暂无${title}`} />
      ) : (
        <div
          ref={ref}
          className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:px-0"
        >
          {isLoading
            ? Array.from({ length: 6 }, (_, index) => (
                <Skeleton
                  key={index}
                  className={cn(
                    "shrink-0 rounded-xl",
                    shelfItemWidth(type),
                    coverAspect(type),
                  )}
                />
              ))
            : items?.map((item, index) => (
                <BlurFade
                  key={item.id}
                  delay={index * 0.04}
                  inView
                  className={cn("shrink-0 snap-start", shelfItemWidth(type))}
                >
                  <ContentCard content={item} />
                </BlurFade>
              ))}
        </div>
      )}
    </section>
  );
}

// Shared "nothing here yet" placeholder for lists.
export function EmptyHint({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed py-8 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

const gridColumns = (type?: ContentType) =>
  type === "video"
    ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4"
    : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-6";

type ContentGridProps = {
  items: ContentSummary[] | undefined;
  type?: ContentType;
  isLoading?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  emptyText?: string;
};

export function ContentGrid({
  items,
  type,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  emptyText = "暂无内容",
}: ContentGridProps) {
  if (isLoading) {
    return (
      <div className={cn("grid gap-x-4 gap-y-6", gridColumns(type))}>
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton
              className={cn("rounded-xl", coverAspect(type ?? "comic"))}
            />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    );
  }

  if (!items?.length) {
    return <EmptyHint>{emptyText}</EmptyHint>;
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <div className={cn("grid w-full gap-x-4 gap-y-8", gridColumns(type))}>
        {items.map((item, index) => (
          <BlurFade key={item.id} delay={(index % 12) * 0.03} inView>
            <ContentCard content={item} />
          </BlurFade>
        ))}
      </div>
      {hasNextPage && (
        <Button
          variant="outline"
          onClick={onLoadMore}
          disabled={isFetchingNextPage}
        >
          {isFetchingNextPage && <Spinner data-icon="inline-start" />}
          加载更多
        </Button>
      )}
    </div>
  );
}
