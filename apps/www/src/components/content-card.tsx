import { BlurFade } from "@kineoir/ui/components/blur-fade";
import { Button } from "@kineoir/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { Spinner } from "@kineoir/ui/components/spinner";
import { cn } from "@kineoir/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { InboxIcon } from "lucide-react";
import { useState } from "react";
import { mediaUrl, sectionByType, type ContentType } from "@/lib/content";

export type ContentSummary = {
  id: string;
  type: ContentType;
  title: string;
  author: string | null;
  coverKey: string | null;
  itemCount?: number;
};

// Videos are landscape; dramas, comics and novels use portrait covers.
const coverAspect = (type: ContentType) =>
  type === "video" ? "aspect-video" : "aspect-[3/4]";

export function Cover({
  type,
  coverKey,
  title,
  className,
}: Pick<ContentSummary, "type" | "coverKey" | "title"> & {
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = sectionByType(type).icon;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl bg-muted",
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
          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <Icon className="size-8" />
        </div>
      )}
    </div>
  );
}

export function ContentCard({ content }: { content: ContentSummary }) {
  const section = sectionByType(content.type);
  return (
    <Link
      to="/content/$id"
      params={{ id: content.id }}
      className="group flex flex-col gap-2"
    >
      <Cover {...content} />
      <div className="flex flex-col gap-0.5">
        <p className="truncate text-sm font-medium">{content.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {[
            content.author,
            content.itemCount ? `${content.itemCount} ${section.unit}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || section.label}
        </p>
      </div>
    </Link>
  );
}

const gridColumns = (type?: ContentType) =>
  type === "video"
    ? "grid-cols-2 lg:grid-cols-4"
    : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6";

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
      <div className={cn("grid gap-4", gridColumns(type))}>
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
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <InboxIcon />
          </EmptyMedia>
          <EmptyTitle>{emptyText}</EmptyTitle>
          <EmptyDescription>稍后再来看看吧</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6">
      <div className={cn("grid w-full gap-4", gridColumns(type))}>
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
