import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import { ScrollArea } from "@kineoir/ui/components/scroll-area";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { mediaKindOf, mediaUrl, storageListQuery } from "@/lib/content";

// Inline preview of a single R2 object. Videos are played as-is (no transcoding/parsing).
export function MediaPreview({ objectKey }: { objectKey: string }) {
  const kind = mediaKindOf(objectKey);
  if (kind === "image")
    return (
      <img
        src={mediaUrl(objectKey)}
        alt={objectKey}
        className="max-h-[70vh] w-full rounded-2xl object-contain"
      />
    );
  if (kind === "video")
    return (
      <video
        src={mediaUrl(objectKey)}
        controls
        className="max-h-[70vh] w-full rounded-2xl bg-black"
      />
    );
  if (kind === "text") return <TextPreview objectKey={objectKey} />;
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>不支持预览</EmptyTitle>
        <EmptyDescription>
          <a href={mediaUrl(objectKey)} target="_blank" rel="noreferrer">
            在新窗口打开
          </a>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

function TextPreview({ objectKey }: { objectKey: string }) {
  const { data, isPending, isError } = useQuery({
    queryKey: ["storage-text", objectKey],
    queryFn: async () => {
      const res = await fetch(mediaUrl(objectKey), { credentials: "include" });
      if (!res.ok) throw new Error(String(res.status));
      return res.text();
    },
  });
  if (isPending) return <Skeleton className="h-64 w-full" />;
  if (isError) return <p className="text-destructive">加载失败</p>;
  return (
    <ScrollArea className="h-[60vh] rounded-2xl border p-4">
      <div className="text-sm leading-7 whitespace-pre-wrap">{data}</div>
    </ScrollArea>
  );
}

// A comic chapter: every image directly under the folder, in natural order.
export function ImageFolderPreview({ prefix }: { prefix: string }) {
  const { data, isPending, isError } = useInfiniteQuery(
    storageListQuery(prefix),
  );
  if (isPending) return <Skeleton className="h-64 w-full" />;
  if (isError) return <p className="text-destructive">加载失败</p>;
  const keys = data.pages
    .flatMap((page) => page.objects.map((object) => object.key))
    .filter((key) => mediaKindOf(key) === "image")
    .sort((a, b) => a.localeCompare(b, "zh-CN", { numeric: true }));
  if (!keys.length)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>没有图片</EmptyTitle>
          <EmptyDescription>{prefix}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  return (
    <ScrollArea className="h-[70vh]">
      <div className="flex flex-col">
        {keys.map((key) => (
          <img key={key} src={mediaUrl(key)} alt={key} loading="lazy" />
        ))}
      </div>
    </ScrollArea>
  );
}
