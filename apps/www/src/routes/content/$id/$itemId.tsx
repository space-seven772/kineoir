import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { toast } from "@kineoir/ui/components/sonner";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  Link,
  createFileRoute,
  useCanGoBack,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { Controls } from "@videojs/react";
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  CrownIcon,
  ChevronRightIcon,
  ListIcon,
  PlayIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CommentSection } from "@/components/comments";
import { ContentActions } from "@/components/content-actions";
import {
  EpisodePanel,
  NUMERIC_TITLE,
  Recommendations,
} from "@/components/episode-panel";
import { Paywall } from "@/components/membership";
import { MediaPlayer } from "@/components/media-player";
import { isMovie, mediaUrl, sectionByType } from "@/lib/content";
import {
  contentQuery,
  itemQuery,
  type ContentDetail,
  type ContentItem,
} from "@/lib/query";
import {
  formatTime,
  getPlayerPrefs,
  resumeTime,
  saveHistory,
  savePlayerPrefs,
  saveProgress,
} from "@/lib/watch";

export const Route = createFileRoute("/content/$id/$itemId")({
  // `?t=` seconds: shared "watch from here" links.
  validateSearch: (search): { t?: number } => {
    const t = Number(search.t);
    return Number.isFinite(t) && t > 0 ? { t: Math.floor(t) } : {};
  },
  loader: ({ context: { queryClient }, params }) =>
    Promise.all([
      queryClient.ensureQueryData(contentQuery(params.id)),
      queryClient.ensureQueryData(itemQuery(params.id, params.itemId)),
    ]),
  pendingComponent: () => (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Skeleton className="aspect-video w-full rounded-xl" />
      <Skeleton className="hidden h-80 rounded-2xl xl:block" />
    </div>
  ),
  errorComponent: () => (
    <p className="py-20 text-center text-muted-foreground">剧集/章节不存在</p>
  ),
  component: Reader,
});

function Reader() {
  const { id, itemId } = Route.useParams();
  const { data: content } = useQuery(contentQuery(id));
  const { data: item } = useQuery(itemQuery(id, itemId));

  useEffect(() => {
    saveHistory(
      id,
      itemId,
      content && item
        ? {
            type: content.type,
            title: content.title,
            author: content.author,
            coverKey: content.coverKey,
            itemTitle: item.title,
            itemCount: content.items.length,
          }
        : undefined,
    );
  }, [id, itemId, content, item]);
  useEffect(() => {
    const previous = document.title;
    if (content && item)
      document.title =
        content.items.length > 1
          ? `${item.title} - ${content.title} - Kineoir`
          : `${content.title} - Kineoir`;
    return () => {
      document.title = previous;
    };
  }, [content, item]);

  if (!content || !item) return null;

  const index = content.items.findIndex((entry) => entry.id === itemId);
  const prev = content.items[index - 1];
  const next = content.items[index + 1];

  if (item.type === "video" || item.type === "drama")
    return (
      <Watch
        key={item.id}
        content={content}
        item={item}
        index={index}
        prev={prev}
        next={next}
      />
    );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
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

      {item.locked && (
        <Paywall level={item.level} unit={sectionByType(item.type).unit} />
      )}
      {item.type === "comic" && !item.locked && (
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
      {item.type === "novel" && item.sourceKey && (
        <NovelText sourceKey={item.sourceKey} />
      )}

      <EpisodeNav id={id} type={item.type} prev={prev} next={next} />
      <ContentActions
        id={id}
        title={content.title}
        className="justify-center"
      />
      <CommentSection
        contentId={id}
        itemId={item.id}
        items={content.items}
        className="border-t pt-6"
      />
    </div>
  );
}

type Episode = { id: string; title: string };

const AUTO_NEXT_SECONDS = 5;

const scrollToComments = () =>
  document
    .getElementById("comments")
    ?.scrollIntoView({ behavior: "smooth", block: "start" });

function Watch({
  content,
  item,
  index,
  prev,
  next,
}: {
  content: ContentDetail;
  item: ContentItem;
  index: number;
  prev?: Episode;
  next?: Episode;
}) {
  const navigate = useNavigate();
  const { t } = Route.useSearch();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [autoNext, setAutoNext] = useState(
    () => getPlayerPrefs().autoNext ?? true,
  );
  const [countdown, setCountdown] = useState<number>();
  // Locked episodes play their trial clip (if any) once, then show the paywall.
  const [previewEnded, setPreviewEnded] = useState(false);
  const src = item.locked ? item.previewKey : item.sourceKey;
  // Decided once per episode: a shared timestamp wins over the saved position.
  const [resumed] = useState(() =>
    t || item.locked ? undefined : resumeTime(item.id),
  );
  const startTime = item.locked ? undefined : (t ?? resumed);
  const section = sectionByType(content.type);
  const isDrama = item.type === "drama";
  const movie = isMovie(content);
  const multi = !movie && content.items.length > 1;
  // Episode cover first; the content cover is only used on single-video pages.
  const poster =
    item.coverKey ?? (content.coverKey && !multi ? content.coverKey : null);

  const goTo = (episode: Episode | undefined) =>
    episode &&
    navigate({
      to: "/content/$id/$itemId",
      params: { id: content.id, itemId: episode.id },
      replace: true,
    });

  useEffect(() => {
    if (!resumed) return undefined;
    const toastId = toast(`已从上次观看的 ${formatTime(resumed)} 继续播放`, {
      action: {
        label: "从头播放",
        onClick: () => {
          if (videoRef.current) videoRef.current.currentTime = 0;
        },
      },
    });
    return () => void toast.dismiss(toastId);
  }, [resumed]);

  useEffect(() => {
    if (countdown === undefined) return undefined;
    if (countdown <= 0) {
      void goTo(next);
      return undefined;
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Shift+N / Shift+P: next / previous episode, page-wide (outside text fields).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { target } = event;
      if (
        !event.shiftKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        (target instanceof Element &&
          target.closest("input, textarea, select, [contenteditable=true]"))
      )
        return;
      const key = event.key.toLowerCase();
      if (key === "n" && next) void goTo(next);
      if (key === "p" && prev) void goTo(prev);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [next, prev]);

  function onEnded() {
    if (!next || !autoNext) return;
    // Short dramas chain instantly, like a feed; longer videos get a cancellable countdown.
    if (isDrama) void goTo(next);
    else setCountdown(AUTO_NEXT_SECONDS);
  }

  const episodes = multi && (
    <EpisodePanel
      contentId={content.id}
      type={content.type}
      items={content.items}
      currentId={item.id}
      fallbackCover={content.coverKey}
      autoNext={autoNext}
      onAutoNextChange={(value) => {
        setAutoNext(value);
        savePlayerPrefs({ autoNext: value });
        if (!value) setCountdown(undefined);
      }}
    />
  );

  return (
    <div className="grid gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <div className={cn(isDrama && "-mx-4 bg-black md:mx-0 md:rounded-xl")}>
          {!src || previewEnded ? (
            <LockedFrame
              poster={poster}
              ratio={isDrama ? 9 / 16 : 16 / 9}
              level={item.level}
              unit={section.unit}
              hasPreview={previewEnded}
            />
          ) : (
            <MediaPlayer
              src={mediaUrl(src)}
              poster={poster ? mediaUrl(poster) : undefined}
              ratio={isDrama ? 9 / 16 : 16 / 9}
              startTime={startTime}
              mediaRef={videoRef}
              onProgress={
                item.locked
                  ? undefined
                  : (time, duration) => saveProgress(item.id, time, duration)
              }
              onEnded={item.locked ? () => setPreviewEnded(true) : onEnded}
              className="max-md:[--media-border-radius:0]"
            >
              <FullscreenBackButton />
              {item.locked && (
                <Link
                  to="/vip"
                  className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white shadow"
                >
                  <CrownIcon className="size-3.5" />
                  试看中 · 开通会员看完整版
                </Link>
              )}
              {countdown !== undefined && next && (
                <NextUp
                  title={next.title}
                  seconds={countdown}
                  onPlay={() => goTo(next)}
                  onCancel={() => setCountdown(undefined)}
                />
              )}
            </MediaPlayer>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-heading text-xl font-semibold tracking-tight md:text-2xl">
              {content.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              <Badge variant="secondary">
                <section.icon data-icon="inline-start" />
                {movie ? "电影" : section.label}
              </Badge>
              {multi && (
                <span className="font-medium text-foreground">
                  第 {index + 1} {section.unit}
                  {!NUMERIC_TITLE.test(item.title) && ` · ${item.title}`}
                </span>
              )}
              {content.author && <span>{content.author}</span>}
              {multi && (
                <span>
                  共 {content.items.length} {section.unit}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <ContentActions
              id={content.id}
              title={multi ? `${content.title} ${item.title}` : content.title}
              currentTime={() => videoRef.current?.currentTime}
              onComment={scrollToComments}
            />
            {multi && (
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  disabled={!prev}
                  onClick={() => goTo(prev)}
                  title="上一集（Shift+P）"
                >
                  <ChevronLeftIcon data-icon="inline-start" />
                  上一{section.unit}
                </Button>
                <Button
                  variant="ghost"
                  disabled={!next}
                  onClick={() => goTo(next)}
                  title="下一集（Shift+N）"
                >
                  下一{section.unit}
                  <ChevronRightIcon data-icon="inline-end" />
                </Button>
              </div>
            )}
          </div>

          {(content.description || content.tags.length > 0) && (
            <Description text={content.description} tags={content.tags} />
          )}
        </div>

        {episodes && <div className="xl:hidden">{episodes}</div>}

        <CommentSection
          contentId={content.id}
          itemId={item.id}
          items={content.items}
          className="border-t pt-6"
        />

        <Recommendations
          contentId={content.id}
          type={content.type}
          className="border-t pt-6 xl:hidden"
        />
      </div>

      <aside className="hidden min-w-0 flex-col gap-6 xl:flex">
        {episodes}
        <Recommendations contentId={content.id} type={content.type} />
      </aside>
    </div>
  );
}

/** Player-sized frame over the blurred poster, shown when a locked episode can't (or no longer) play. */
function LockedFrame({
  poster,
  ratio,
  level,
  unit,
  hasPreview,
}: {
  poster: string | null;
  ratio: number;
  level: ContentItem["level"];
  unit: string;
  hasPreview: boolean;
}) {
  return (
    <div
      className="relative mx-auto overflow-hidden bg-black md:rounded-xl"
      style={{
        aspectRatio: ratio,
        width: `min(100%, calc((100svh - 8rem) * ${ratio}))`,
        minHeight: "18rem",
      }}
    >
      {poster && (
        <img
          src={mediaUrl(poster)}
          alt=""
          className="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-md"
        />
      )}
      <Paywall
        overlay
        level={level}
        unit={unit}
        hasPreview={hasPreview}
        className="absolute inset-0"
      />
    </div>
  );
}

/** Fullscreen-only top-left overlay (the top bar has the back button otherwise); fades with the player controls. */
function FullscreenBackButton() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  if (!canGoBack) return null;
  return (
    <Controls.Root>
      <Controls.Content className="pointer-events-none absolute top-0 left-0 z-10 hidden p-3 [:fullscreen_&]:block transition-[opacity,visibility] duration-250 not-data-visible:invisible not-data-visible:opacity-0">
        <button
          type="button"
          onClick={() => router.history.back()}
          aria-label="返回"
          className="pointer-events-auto flex size-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm transition-colors hover:bg-black/60 focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:outline-none"
        >
          <ArrowLeftIcon className="size-5" />
        </button>
      </Controls.Content>
    </Controls.Root>
  );
}

function NextUp({
  title,
  seconds,
  onPlay,
  onCancel,
}: {
  title: string;
  seconds: number;
  onPlay: () => void;
  onCancel: () => void;
}) {
  const progress = 1 - seconds / AUTO_NEXT_SECONDS;
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/75 p-4 text-center text-white backdrop-blur-sm">
      <p className="text-sm text-white/70">{seconds} 秒后播放下一集</p>
      <p className="max-w-md truncate text-lg font-semibold">{title}</p>
      <button
        type="button"
        onClick={onPlay}
        aria-label="立即播放下一集"
        className="relative flex size-16 items-center justify-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
      >
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
          <circle
            cx="18"
            cy="18"
            r="16.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray={`${progress * 103.7} 103.7`}
            className="transition-[stroke-dasharray] duration-1000 ease-linear"
          />
        </svg>
        <PlayIcon className="size-6 fill-current" />
      </button>
      <Button
        size="sm"
        variant="ghost"
        onClick={onCancel}
        className="text-white hover:bg-white/15 hover:text-white"
      >
        <XIcon data-icon="inline-start" />
        取消
      </Button>
    </div>
  );
}

function Description({ text, tags }: { text: string | null; tags: string[] }) {
  const [open, setOpen] = useState(false);
  const long = (text?.length ?? 0) > 120 || (text?.split("\n").length ?? 0) > 3;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-muted/50 p-4 text-sm">
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <Badge
              key={tag}
              variant="outline"
              render={<Link to="/search" search={{ q: tag }} />}
            >
              #{tag}
            </Badge>
          ))}
        </div>
      )}
      {text && (
        <p
          className={cn(
            "whitespace-pre-line text-foreground/80",
            !open && "line-clamp-3",
          )}
        >
          {text}
        </p>
      )}
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="self-start text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          {open ? "收起" : "展开更多"}
        </button>
      )}
    </div>
  );
}

function EpisodeNav({
  id,
  type,
  prev,
  next,
}: {
  id: string;
  type: "comic" | "novel";
  prev?: Episode;
  next?: Episode;
}) {
  const unit = sectionByType(type).unit;
  return (
    <div className="grid w-full grid-cols-3 gap-2">
      <Button
        variant="outline"
        disabled={!prev}
        render={
          prev ? (
            <Link
              to="/content/$id/$itemId"
              params={{ id, itemId: prev.id }}
              replace
            />
          ) : undefined
        }
        nativeButton={!prev}
      >
        <ChevronLeftIcon data-icon="inline-start" />
        上一{unit}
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
              replace
            />
          ) : undefined
        }
        nativeButton={!next}
      >
        下一{unit}
        <ChevronRightIcon data-icon="inline-end" />
      </Button>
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
