import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kineoir/ui/components/alert-dialog";
import { Button } from "@kineoir/ui/components/button";
import { Link } from "@tanstack/react-router";
import { HistoryIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { Cover } from "@/components/content-card";
import { isReadable, sectionByType } from "@/lib/content";
import {
  clearHistory,
  formatRelative,
  getAllProgress,
  getHistoryList,
  removeHistory,
  type HistoryEntry,
  type Progress,
} from "@/lib/watch";

const LIMIT = 30;

export function WatchHistory() {
  // localStorage only changes on the reader page, so reading once on mount is enough.
  const [entries, setEntries] = useState(getHistoryList);
  const [progress] = useState(getAllProgress);
  const [confirming, setConfirming] = useState(false);

  const remove = (contentId: string) => {
    removeHistory(contentId);
    setEntries(getHistoryList());
  };

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
          <HistoryIcon className="size-5" />
          观看历史
        </h2>
        {entries.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => setConfirming(true)}
          >
            <Trash2Icon data-icon="inline-start" />
            清空
          </Button>
        )}
      </div>

      {entries.length ? (
        <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:px-0">
          {entries.slice(0, LIMIT).map((entry) => (
            <HistoryCard
              key={entry.contentId}
              entry={entry}
              progress={progress[entry.itemId]}
              onRemove={() => remove(entry.contentId)}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed py-8 text-center text-sm text-muted-foreground">
          还没有观看记录
        </p>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>清空观看历史？</AlertDialogTitle>
            <AlertDialogDescription>
              仅清除本设备上的记录，播放进度会保留。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                clearHistory();
                setEntries([]);
              }}
            >
              清空
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function HistoryCard({
  entry,
  progress,
  onRemove,
}: {
  entry: HistoryEntry;
  progress: Progress | undefined;
  onRemove: () => void;
}) {
  const { snapshot } = entry;
  const percent = progress
    ? Math.min(100, (progress.time / progress.duration) * 100)
    : 0;
  const position =
    snapshot.itemCount > 1
      ? `${isReadable(snapshot.type) ? "读到" : "看到"} ${snapshot.itemTitle}`
      : sectionByType(snapshot.type).label;

  return (
    <div className="group relative w-56 shrink-0 snap-start md:w-64">
      <Link
        to="/content/$id/$itemId"
        params={{ id: entry.contentId, itemId: entry.itemId }}
        className="flex flex-col gap-3"
      >
        <Cover {...snapshot} className="aspect-video">
          {percent > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-foreground/20">
              <div
                className="h-full bg-primary"
                style={{ width: `${percent}%` }}
              />
            </div>
          )}
        </Cover>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="truncate text-sm font-semibold">{snapshot.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {position} · {formatRelative(entry.at)}
          </p>
        </div>
      </Link>
      <Button
        variant="secondary"
        size="icon-xs"
        aria-label="删除记录"
        className="absolute top-2 right-2 bg-background/80 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 focus-visible:opacity-100 max-md:opacity-100"
        onClick={onRemove}
      >
        <XIcon />
      </Button>
    </div>
  );
}
