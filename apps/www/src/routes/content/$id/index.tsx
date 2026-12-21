import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { CheckIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import { CommentSection } from "@/components/comments";
import { ContentActions } from "@/components/content-actions";
import { Cover } from "@/components/content-card";
import { EpisodeAccessTag } from "@/components/episode-panel";
import { VipBadge } from "@/components/membership";
import {
  isMovie,
  isReadable,
  mediaUrl,
  sectionByType,
  startLabel,
} from "@/lib/content";
import { contentQuery, type ContentDetail } from "@/lib/query";
import {
  getAllProgress,
  getHistory,
  isFinished,
  type Progress,
} from "@/lib/watch";

export const Route = createFileRoute("/content/$id/")({
  loader: async ({ context, params }) => {
    const content = await context.queryClient.ensureQueryData(
      contentQuery(params.id),
    );
    // Videos and dramas skip the detail page: jump straight into the player (resuming where left off).
    if (!isReadable(content.type) && content.items.length) {
      const lastItemId = getHistory(params.id)?.itemId;
      const start =
        content.items.find((item) => item.id === lastItemId) ??
        content.items[0];
      throw redirect({
        to: "/content/$id/$itemId",
        params: { id: params.id, itemId: start.id },
        replace: true,
      });
    }
    return content;
  },
  pendingComponent: DetailSkeleton,
  errorComponent: () => (
    <p className="py-20 text-center text-muted-foreground">
      内容不存在或已下架
    </p>
  ),
  component: Detail,
});

function Detail() {
  const { id } = Route.useParams();
  const { data: content } = useQuery(contentQuery(id));
  // Read once: local watch history (see lib/watch).
  const [lastItemId] = useState(() => getHistory(id)?.itemId);
  const [progress] = useState(getAllProgress);
  if (!content) return null;
  const section = sectionByType(content.type);
  const [first] = content.items;
  const last = content.items.find((item) => item.id === lastItemId);
  const start = last ?? first;
  const movie = isMovie(content);
  const thumbs = content.items.some((item) => item.coverKey);

  return (
    <div className="flex flex-col gap-8">
      <section className="dark relative isolate -mx-4 -mt-4 overflow-hidden bg-background text-foreground md:mx-0 md:mt-0 md:rounded-3xl">
        {content.coverKey && (
          <img
            src={mediaUrl(content.coverKey)}
            alt=""
            className="absolute inset-0 -z-10 size-full scale-125 object-cover opacity-50 blur-3xl"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-background via-background/70 to-background/30" />
        <div className="flex flex-col gap-6 p-6 md:flex-row md:items-end md:gap-10 md:p-10">
          <Cover
            {...content}
            className={cn(
              "w-40 shrink-0 self-center shadow-2xl md:w-56 md:self-end",
              content.type === "video" && "w-full md:w-[28rem]",
            )}
          />
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">
                <section.icon data-icon="inline-start" />
                {movie ? "电影" : section.label}
              </Badge>
              {content.level && content.level.rank > 0 && (
                <VipBadge level={content.level} className="py-1 text-xs" />
              )}
              {content.level &&
                content.level.rank > 0 &&
                !movie &&
                content.freeItemCount > 0 && (
                  <span className="text-xs text-muted-foreground">
                    前 {content.freeItemCount} {section.unit}免费
                  </span>
                )}
            </div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
              {content.title}
            </h1>
            <p className="text-sm text-muted-foreground">
              {[
                content.author,
                !movie && `共 ${content.items.length} ${section.unit}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {content.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {content.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
            {content.description && (
              <p className="line-clamp-4 max-w-2xl text-sm whitespace-pre-line text-foreground/80">
                {content.description}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {start && (
                <Button
                  render={
                    <Link
                      to="/content/$id/$itemId"
                      params={{ id, itemId: start.id }}
                    />
                  }
                  nativeButton={false}
                  size="lg"
                >
                  <PlayIcon data-icon="inline-start" className="fill-current" />
                  {last
                    ? `继续${isReadable(content.type) ? "阅读" : "观看"}${!movie && content.items.length > 1 ? ` ${last.title}` : ""}`
                    : movie
                      ? "立即播放"
                      : startLabel(content.type)}
                </Button>
              )}
              <ContentActions
                id={id}
                title={content.title}
                size="lg"
                onComment={() =>
                  document
                    .getElementById("comments")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              />
            </div>
          </div>
        </div>
      </section>

      {!movie && (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-semibold">
            {isReadable(content.type) ? "目录" : "选集"}
          </h2>
          {thumbs ? (
            <EpisodeGrid
              content={content}
              lastItemId={lastItemId}
              progress={progress}
            />
          ) : content.items.length ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {content.items.map((item) => (
                <Button
                  key={item.id}
                  variant={item.id === lastItemId ? "secondary" : "outline"}
                  className={cn(
                    "relative justify-start overflow-hidden",
                    isFinished(progress[item.id]) && "text-muted-foreground",
                  )}
                  render={
                    <Link
                      to="/content/$id/$itemId"
                      params={{ id, itemId: item.id }}
                    />
                  }
                  nativeButton={false}
                >
                  <span className="truncate">{item.title}</span>
                  {isFinished(progress[item.id]) && (
                    <CheckIcon data-icon="inline-end" className="ml-auto" />
                  )}
                  <EpisodeAccessTag
                    item={item}
                    className="absolute top-0 right-0"
                  />
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">暂未更新</p>
          )}
        </section>
      )}

      <CommentSection
        contentId={id}
        items={content.items}
        className="max-w-4xl"
      />
    </div>
  );
}

// Episodes with their own covers: a card grid of stills, falling back to the content cover.
function EpisodeGrid({
  content,
  lastItemId,
  progress,
}: {
  content: ContentDetail;
  lastItemId?: string;
  progress: Record<string, Progress>;
}) {
  const portrait = content.type === "drama";
  return (
    <div
      className={cn(
        "grid gap-x-4 gap-y-5",
        portrait
          ? "grid-cols-3 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-8"
          : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4",
      )}
    >
      {content.items.map((item, index) => {
        const watched = progress[item.id];
        const done = isFinished(watched);
        const percent = watched
          ? Math.min(100, (watched.time / watched.duration) * 100)
          : 0;
        const coverKey = item.coverKey ?? content.coverKey;
        return (
          <Link
            key={item.id}
            to="/content/$id/$itemId"
            params={{ id: content.id, itemId: item.id }}
            className="group flex flex-col gap-2"
          >
            <div
              className={cn(
                "relative overflow-hidden rounded-xl bg-muted ring-1 ring-foreground/5",
                portrait ? "aspect-[3/4]" : "aspect-video",
                item.id === lastItemId && "ring-2 ring-primary",
              )}
            >
              {coverKey && (
                <img
                  src={mediaUrl(coverKey)}
                  alt={item.title}
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
              )}
              <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-medium text-white tabular-nums">
                {index + 1}
              </span>
              <EpisodeAccessTag
                item={item}
                className="absolute top-0 left-0 rounded-br-lg rounded-bl-none px-1.5 py-0.5 text-[10px]"
              />
              {done && (
                <span className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-black/70 text-white">
                  <CheckIcon className="size-3" />
                </span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                <PlayIcon className="size-8 fill-white text-white" />
              </span>
              {percent > 0 && !done && (
                <span
                  className="absolute bottom-0 left-0 h-1 bg-primary"
                  style={{ width: `${percent}%` }}
                />
              )}
            </div>
            <p
              className={cn(
                "line-clamp-2 text-sm font-medium group-hover:text-primary",
                done && "text-muted-foreground",
              )}
            >
              {item.title}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:p-10">
      <Skeleton className="aspect-[3/4] w-40 self-center rounded-xl md:w-56" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}
