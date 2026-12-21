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
import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kineoir/ui/components/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kineoir/ui/components/table";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  EyeIcon,
  FolderInputIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "@kineoir/ui/components/sonner";
import { ImageFolderPreview, MediaPreview } from "@/components/storage/media-preview";
import { R2PickerDialog } from "@/components/storage/r2-picker-dialog";
import { ContentInteractions } from "@/components/comments/content-interactions";
import { IconAction } from "@/components/icon-action";
import { api } from "@/lib/api";
import {
  contentDetailQuery,
  contentStatusMeta,
  contentTypeMeta,
  errorMessage,
  formatDate,
  hasItemCovers,
  isMovie,
  mediaUrl,
  videoFormatMeta,
  type ContentDetail as ContentDetailData,
  type ContentItem,
  type ContentType,
} from "@/lib/content";
import { unwrap } from "@/lib/query";
import { ContentFormDialog, type ContentFormValues } from "./content-form-dialog";
import { LevelBadge } from "@/components/membership/level-badge";
import { levelsQuery } from "@/lib/membership";
import { ItemFormDialog, type ItemFormValues } from "./item-form-dialog";

export function ContentDetail({ type, id }: { type: ContentType; id: string }) {
  const meta = contentTypeMeta[type];
  const queryClient = useQueryClient();
  const detailQuery = contentDetailQuery(id);
  const { data, isPending, isError, error } = useQuery(detailQuery);
  const { data: levels = [] } = useQuery(levelsQuery);
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ContentItem>();
  const [deletingItem, setDeletingItem] = useState<ContentItem>();
  const [previewItem, setPreviewItem] = useState<ContentItem>();

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: detailQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: ["contents", type] }),
      queryClient.invalidateQueries({ queryKey: ["tags", type] }),
    ]);

  async function run<T>(action: () => Promise<T>, success: string | ((result: T) => string)) {
    try {
      const result = await action();
      toast.success(typeof success === "string" ? success : success(result));
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
      throw err;
    }
  }

  if (isPending)
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );

  if (isError || data.type !== type)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{isError ? "加载失败" : `未找到该${meta.label}`}</EmptyTitle>
          <EmptyDescription>{isError ? errorMessage(error) : id}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" render={<Link to={meta.path} />} nativeButton={false}>
            <ArrowLeftIcon data-icon="inline-start" />
            返回列表
          </Button>
        </EmptyContent>
      </Empty>
    );

  const items = data.items;
  const movie = isMovie(data);
  const withCover = hasItemCovers(data);
  // A movie's single item is "the video", not an episode.
  const itemLabel = movie ? "视频" : meta.item;
  const canAdd = !movie || items.length === 0;
  const level = levels.find(
    (item) => item.id === data.levelId && item.rank > 0,
  );

  function move(index: number, offset: -1 | 1) {
    const ids = items.map((item) => item.id);
    const target = index + offset;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    // Optimistic: reorder locally, then persist.
    queryClient.setQueryData(detailQuery.queryKey, (old?: ContentDetailData) =>
      old && {
        ...old,
        items: ids.map((itemId, i) => ({ ...old.items.find((item) => item.id === itemId)!, sort: i + 1 })),
      },
    );
    unwrap(api.admin.contents({ id }).items.order.put({ ids }))
      .catch((err) => toast.error(errorMessage(err)))
      .finally(refresh);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {data.title}
            {data.type === "video" && data.format && (
              <Badge variant="outline">{videoFormatMeta[data.format].label}</Badge>
            )}
            <Badge variant={contentStatusMeta[data.status].variant}>
              {contentStatusMeta[data.status].label}
            </Badge>
            {level && <LevelBadge level={level} />}
          </CardTitle>
          <CardDescription>
            {[data.author, `更新于 ${formatDate(data.updatedAt)}`].filter(Boolean).join(" · ")}
          </CardDescription>
          <CardAction className="flex gap-2">
            <Button variant="outline" render={<Link to={meta.path} />} nativeButton={false}>
              <ArrowLeftIcon data-icon="inline-start" />
              返回
            </Button>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <PencilIcon data-icon="inline-start" />
              编辑信息
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="flex gap-4">
          {data.coverKey ? (
            <img
              src={mediaUrl(data.coverKey)}
              alt={data.title}
              className="h-40 w-28 shrink-0 rounded-xl object-cover"
            />
          ) : (
            <div className="flex h-40 w-28 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
              <meta.icon />
            </div>
          )}
          <div className="flex min-w-0 flex-col gap-3">
            {data.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {data.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-sm whitespace-pre-wrap text-muted-foreground">
              {data.description || "暂无简介"}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{movie ? "正片" : meta.item}</CardTitle>
          <CardDescription>
            {movie ? (
              "电影只包含一个视频文件"
            ) : (
              <>
                共 {items.length} {meta.unit}
                {type === "comic" ? "，每话对应 R2 中的一个图片文件夹" : ""}
                {withCover ? "，每集可单独设置封面" : ""}
                {level
                  ? data.freeItemCount > 0
                    ? `；前 ${data.freeItemCount} ${meta.unit}免费，其余需${level.name}`
                    : `；全部需${level.name}`
                  : ""}
              </>
            )}
          </CardDescription>
          {canAdd && (
            <CardAction className="flex gap-2">
              {!movie && (
                <Button variant="outline" onClick={() => setImportOpen(true)}>
                  <FolderInputIcon data-icon="inline-start" />
                  从文件夹导入
                </Button>
              )}
              <Button onClick={() => setAddOpen(true)}>
                <PlusIcon data-icon="inline-start" />
                {movie ? "选择视频" : `添加${meta.item}`}
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {!items.length ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <meta.icon />
                </EmptyMedia>
                <EmptyTitle>还没有{itemLabel}</EmptyTitle>
                <EmptyDescription>
                  {movie
                    ? "从 R2 存储桶中选择电影的视频文件"
                    : type === "comic"
                      ? "选择一个包含多个章节子文件夹的目录批量导入，或逐话添加"
                      : "选择一个 R2 文件夹批量导入其中的文件，或逐个添加"}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {!movie && <TableHead className="w-16">序号</TableHead>}
                  {withCover && <TableHead className="w-28">封面</TableHead>}
                  <TableHead>标题</TableHead>
                  <TableHead className="hidden md:table-cell">资源</TableHead>
                  <TableHead className="w-44 text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, index) => (
                  <TableRow key={item.id}>
                    {!movie && <TableCell className="text-muted-foreground">{index + 1}</TableCell>}
                    {withCover && (
                      <TableCell>
                        {item.coverKey ? (
                          <img
                            src={mediaUrl(item.coverKey)}
                            alt=""
                            loading="lazy"
                            className="aspect-video w-24 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex aspect-video w-24 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">
                            未设置
                          </div>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="max-w-0 font-medium">
                      <div className="flex items-center gap-2">
                        <span className="truncate">{item.title}</span>
                        {level &&
                          (index < data.freeItemCount ? (
                            <Badge variant="secondary">免费</Badge>
                          ) : (
                            <LevelBadge level={level} />
                          ))}
                        {level && item.previewKey && <Badge variant="outline">试看</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="hidden max-w-0 truncate font-mono text-xs text-muted-foreground md:table-cell">
                      {item.sourceKey}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <IconAction label="预览" onClick={() => setPreviewItem(item)}>
                          <EyeIcon />
                        </IconAction>
                        {!movie && (
                          <>
                            <IconAction label="上移" disabled={index === 0} onClick={() => move(index, -1)}>
                              <ArrowUpIcon />
                            </IconAction>
                            <IconAction
                              label="下移"
                              disabled={index === items.length - 1}
                              onClick={() => move(index, 1)}
                            >
                              <ArrowDownIcon />
                            </IconAction>
                          </>
                        )}
                        <IconAction label="编辑" onClick={() => setEditingItem(item)}>
                          <PencilIcon />
                        </IconAction>
                        <IconAction label="删除" onClick={() => setDeletingItem(item)}>
                          <Trash2Icon />
                        </IconAction>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ContentInteractions type={type} id={id} stats={data.stats} />

      <ContentFormDialog
        type={type}
        open={editOpen}
        onOpenChange={setEditOpen}
        initial={data}
        onSubmit={(values: ContentFormValues) =>
          run(() => unwrap(api.admin.contents({ id }).patch(values)), "已保存")
        }
      />
      <ItemFormDialog
        type={type}
        open={addOpen}
        onOpenChange={setAddOpen}
        nextIndex={items.length + 1}
        label={itemLabel}
        withCover={withCover}
        withPreview={Boolean(level)}
        onSubmit={(values: ItemFormValues) =>
          run(() => unwrap(api.admin.contents({ id }).items.post(values)), `已添加${itemLabel}`)
        }
      />
      <ItemFormDialog
        type={type}
        open={Boolean(editingItem)}
        onOpenChange={(open) => !open && setEditingItem(undefined)}
        initial={editingItem}
        nextIndex={items.length + 1}
        label={itemLabel}
        withCover={withCover}
        withPreview={Boolean(level)}
        onSubmit={(values) =>
          run(
            () => unwrap(api.admin.contents({ id }).items({ itemId: editingItem!.id }).patch(values)),
            "已保存",
          )
        }
      />
      <R2PickerDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        mode="folder"
        title="从文件夹导入"
        description={
          type === "comic"
            ? "每个子文件夹导入为一话；若所选文件夹内直接是图片，则整体导入为一话。已导入的会被跳过。"
            : `文件夹内的${meta.sourceKind === "video" ? "视频" : "文本"}文件按文件名自然排序后导入，已导入的会被跳过。`
        }
        onSelect={(prefix) =>
          void run(
            () => unwrap(api.admin.contents({ id }).items.import.post({ prefix })),
            (result) =>
              `导入 ${result.created} ${meta.unit}` + (result.skipped ? `，跳过 ${result.skipped} 个已存在` : ""),
          ).catch(() => {})
        }
      />
      <Dialog open={Boolean(previewItem)} onOpenChange={(open) => !open && setPreviewItem(undefined)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{previewItem?.title}</DialogTitle>
            <DialogDescription className="truncate">{previewItem?.sourceKey}</DialogDescription>
          </DialogHeader>
          {previewItem &&
            (type === "comic" ? (
              <ImageFolderPreview prefix={previewItem.sourceKey} />
            ) : (
              <MediaPreview objectKey={previewItem.sourceKey} />
            ))}
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deletingItem)} onOpenChange={(open) => !open && setDeletingItem(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除「{deletingItem?.title}」？</AlertDialogTitle>
            <AlertDialogDescription>只删除{itemLabel}记录，R2 中的文件不会被删除。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const itemId = deletingItem?.id;
                setDeletingItem(undefined);
                if (itemId)
                  void run(() => unwrap(api.admin.contents({ id }).items({ itemId }).delete()), "已删除").catch(
                    () => {},
                  );
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
