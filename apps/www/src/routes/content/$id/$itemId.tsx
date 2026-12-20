import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon, ListIcon } from "lucide-react";
import { MediaPlayer } from "@/components/media-player";
import { mediaUrl } from "@/lib/content";
import { contentQuery, itemQuery } from "@/lib/query";

export const Route = createFileRoute("/content/$id/$itemId")({
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(contentQuery(params.id)),
      queryClient.ensureQueryData(itemQuery(params.id, params.itemId)),
    ]),
  pendingComponent: () => (
    <Skeleton className="aspect-video w-full rounded-xl" />
  ),
  errorComponent: () => (
    <p className="py-20 text-center text-muted-foreground">剧集/章节不存在</p>
  ),
  component: Reader,
});

function Reader() {
  const { id, itemId } = Route.useParams();
  const navigate = useNavigate();
  const { data: content } = useQuery(contentQuery(id));
  const { data: item } = useQuery(itemQuery(id, itemId));
  if (!content || !item) return null;

  const index = content.items.findIndex((entry) => entry.id === itemId);
  const prev = content.items[index - 1];
  const next = content.items[index + 1];

  const isPlayer = item.type === "video" || item.type === "drama";

  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-4",
        !isPlayer && "max-w-4xl",
      )}
    >
      <div className="flex flex-col gap-0.5">
        <Link
          to="/content/$id"
          params={{ id }}
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          {content.title}
        </Link>
        <h1 className="font-heading text-xl font-semibold">{item.title}</h1>
      </div>

      {item.type === "video" && (
        <MediaPlayer
          key={item.id}
          src={mediaUrl(item.sourceKey)}
          ratio={16 / 9}
        />
      )}
      {item.type === "drama" && (
        <MediaPlayer
          key={item.id}
          src={mediaUrl(item.sourceKey)}
          ratio={9 / 16}
          onEnded={() =>
            next &&
            navigate({
              to: "/content/$id/$itemId",
              params: { id, itemId: next.id },
            })
          }
        />
      )}
      {item.type === "comic" && (
        <div className="mx-auto flex w-full max-w-3xl flex-col">
          {item.pages.map((key, page) => (
            <img
              key={key}
              src={mediaUrl(key)}
              alt={`${item.title} 第 ${page + 1} 页`}
              loading="lazy"
              className="w-full"
            />
          ))}
        </div>
      )}
      {item.type === "novel" && <NovelText sourceKey={item.sourceKey} />}

      <div className="mx-auto grid w-full max-w-4xl grid-cols-3 gap-2">
        <Button
          variant="outline"
          disabled={!prev}
          render={
            prev ? (
              <Link
                to="/content/$id/$itemId"
                params={{ id, itemId: prev.id }}
              />
            ) : undefined
          }
          nativeButton={!prev}
        >
          <ChevronLeftIcon data-icon="inline-start" />
          上一{item.type === "novel" ? "章" : "集"}
        </Button>
        <Button
          variant="outline"
          render={<Link to="/content/$id" params={{ id }} />}
          nativeButton={false}
        >
          <ListIcon data-icon="inline-start" />
          目录
        </Button>
        <Button
          variant="outline"
          disabled={!next}
          render={
            next ? (
              <Link
                to="/content/$id/$itemId"
                params={{ id, itemId: next.id }}
              />
            ) : undefined
          }
          nativeButton={!next}
        >
          下一{item.type === "novel" ? "章" : "集"}
          <ChevronRightIcon data-icon="inline-end" />
        </Button>
      </div>
    </div>
  );
}

// HTML chapters are shown as plain text: never inject stored markup into the page.
async function fetchText(key: string) {
  const response = await fetch(mediaUrl(key));
  if (!response.ok) throw new Error(response.statusText);
  const text = await response.text();
  return /\.html?$/i.test(key)
    ? (new DOMParser().parseFromString(text, "text/html").body.textContent ??
        "")
    : text;
}

function NovelText({ sourceKey }: { sourceKey: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["text", sourceKey],
    queryFn: () => fetchText(sourceKey),
    staleTime: Infinity,
  });
  if (isLoading)
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </div>
    );
  if (isError)
    return <p className="text-muted-foreground">章节加载失败，请稍后重试</p>;
  return (
    <article className="mx-auto w-full max-w-3xl text-base leading-8 whitespace-pre-wrap md:text-lg md:leading-9">
      {data}
    </article>
  );
}
