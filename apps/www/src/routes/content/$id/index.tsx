import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import { CommentSection } from "@/components/comments";
import { ContentActions } from "@/components/content-actions";
import { Cover } from "@/components/content-card";
import { isReadable, mediaUrl, sectionByType, startLabel } from "@/lib/content";
import { contentQuery } from "@/lib/query";
import { getAllProgress, getHistory, isFinished } from "@/lib/watch";

export const Route = createFileRoute("/content/$id/")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(contentQuery(params.id)),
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
            <Badge variant="secondary" className="self-start">
              <section.icon data-icon="inline-start" />
              {section.label}
            </Badge>
            <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
              {content.title}
            </h1>
            <p className="text-sm text-muted-foreground">
              {[content.author, `共 ${content.items.length} ${section.unit}`]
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
                    ? `继续${isReadable(content.type) ? "阅读" : "观看"}${content.items.length > 1 ? ` ${last.title}` : ""}`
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

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-semibold">
          {isReadable(content.type) ? "目录" : "选集"}
        </h2>
        {content.items.length ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {content.items.map((item) => (
              <Button
                key={item.id}
                variant={item.id === lastItemId ? "secondary" : "outline"}
                className={cn(
                  "justify-start",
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
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">暂未更新</p>
        )}
      </section>

      <CommentSection
        contentId={id}
        items={content.items}
        className="max-w-4xl"
      />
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
