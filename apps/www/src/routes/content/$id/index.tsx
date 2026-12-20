import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { cn } from "@kineoir/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { HeartIcon, PlayIcon, Share2Icon, StarIcon } from "lucide-react";
import { toast } from "@kineoir/ui/components/sonner";
import { Cover } from "@/components/content-card";
import { api } from "@/lib/api";
import { isReadable, mediaUrl, sectionByType, startLabel } from "@/lib/content";
import {
  contentQuery,
  errorMessage,
  favoritesQuery,
  interactionsQuery,
  unwrap,
} from "@/lib/query";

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
  if (!content) return null;
  const section = sectionByType(content.type);
  const [first] = content.items;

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
              {first && (
                <Button
                  render={
                    <Link
                      to="/content/$id/$itemId"
                      params={{ id, itemId: first.id }}
                    />
                  }
                  nativeButton={false}
                  size="lg"
                >
                  <PlayIcon data-icon="inline-start" className="fill-current" />
                  {startLabel(content.type)}
                </Button>
              )}
              <Interactions id={id} title={content.title} />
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
                variant="outline"
                className="justify-start"
                render={
                  <Link
                    to="/content/$id/$itemId"
                    params={{ id, itemId: item.id }}
                  />
                }
                nativeButton={false}
              >
                <span className="truncate">{item.title}</span>
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">暂未更新</p>
        )}
      </section>
    </div>
  );
}

function Interactions({ id, title }: { id: string; title: string }) {
  const queryClient = useQueryClient();
  const { data: state } = useQuery(interactionsQuery(id));

  const save = (next: NonNullable<typeof state>) =>
    queryClient.setQueryData(interactionsQuery(id).queryKey, next);

  const toggle = useMutation({
    mutationFn: (kind: "like" | "favorite") => {
      const endpoint = api.contents({ id })[kind];
      const on = kind === "like" ? !state?.liked : !state?.favorited;
      return unwrap(on ? endpoint.put() : endpoint.delete());
    },
    onSuccess: (next, kind) => {
      save(next);
      if (kind === "favorite")
        void queryClient.invalidateQueries({
          queryKey: favoritesQuery.queryKey,
        });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("链接已复制");
      }
    } catch {
      return; // Cancelled by the user.
    }
    const { data } = await api
      .contents({ id })
      .shares.post({ channel: "link" });
    if (data) save(data);
  }

  return (
    <>
      <Button
        size="lg"
        variant={state?.liked ? "secondary" : "outline"}
        onClick={() => toggle.mutate("like")}
        disabled={!state || toggle.isPending}
      >
        <HeartIcon
          data-icon="inline-start"
          className={cn(state?.liked && "fill-current")}
        />
        {state?.likeCount ?? 0}
      </Button>
      <Button
        size="lg"
        variant={state?.favorited ? "secondary" : "outline"}
        onClick={() => toggle.mutate("favorite")}
        disabled={!state || toggle.isPending}
      >
        <StarIcon
          data-icon="inline-start"
          className={cn(state?.favorited && "fill-current")}
        />
        {state?.favorited ? "已收藏" : "收藏"}
      </Button>
      <Button size="lg" variant="outline" onClick={share}>
        <Share2Icon data-icon="inline-start" />
        {state?.shareCount ?? 0}
      </Button>
    </>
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
