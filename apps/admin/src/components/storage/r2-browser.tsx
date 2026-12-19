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
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@kineoir/ui/components/breadcrumb";
import { Button } from "@kineoir/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@kineoir/ui/components/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import { Field, FieldGroup, FieldLabel } from "@kineoir/ui/components/field";
import { Input } from "@kineoir/ui/components/input";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { Spinner } from "@kineoir/ui/components/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kineoir/ui/components/table";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckIcon,
  CopyIcon,
  CornerLeftUpIcon,
  EyeIcon,
  FileIcon,
  FileTextIcon,
  FilmIcon,
  FolderIcon,
  FolderPlusIcon,
  ImageIcon,
  RefreshCwIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { Fragment, useRef, useState, type FormEvent } from "react";
import { toast } from "@kineoir/ui/components/sonner";
import { IconAction } from "@/components/icon-action";
import { api } from "@/lib/api";
import {
  errorMessage,
  formatBytes,
  formatDate,
  mediaKindOf,
  storageListQuery,
  uploadFile,
  type MediaKind,
} from "@/lib/content";
import { unwrap } from "@/lib/query";
import { MediaPreview } from "./media-preview";

const kindIcons: Record<MediaKind, typeof FileIcon> = {
  video: FilmIcon,
  image: ImageIcon,
  text: FileTextIcon,
};

const nameOf = (key: string, prefix: string) => key.slice(prefix.length);

export type R2BrowserProps = {
  // `browse`: manage files. `file` / `folder`: pick a key and report it through `onSelect`.
  mode?: "browse" | "file" | "folder";
  // In `file` mode only files of this kind can be selected.
  accept?: MediaKind;
  initialPrefix?: string;
  onSelect?: (key: string) => void;
};

export function R2Browser({
  mode = "browse",
  accept,
  initialPrefix = "",
  onSelect,
}: R2BrowserProps) {
  const queryClient = useQueryClient();
  const [prefix, setPrefix] = useState(initialPrefix);
  const [previewKey, setPreviewKey] = useState<string>();
  const [deleteKey, setDeleteKey] = useState<string>();
  const [folderOpen, setFolderOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const listQuery = storageListQuery(prefix);
  const { data, isPending, isError, error, hasNextPage, fetchNextPage, isFetching, isFetchingNextPage, refetch } =
    useInfiniteQuery(listQuery);

  const folders = data?.pages.flatMap((page) => page.folders) ?? [];
  const objects = data?.pages.flatMap((page) => page.objects) ?? [];
  const segments = prefix.split("/").filter(Boolean);

  const refresh = () => queryClient.invalidateQueries({ queryKey: listQuery.queryKey });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    let done = 0;
    for (const file of Array.from(files)) {
      try {
        await uploadFile(prefix + file.name, file);
        done++;
      } catch (err) {
        toast.error(`${file.name} 上传失败：${errorMessage(err)}`);
      }
    }
    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    if (done) toast.success(`已上传 ${done} 个文件`);
    await refresh();
  }

  async function remove(key: string) {
    try {
      await unwrap(api.admin.storage.file.delete({}, { query: { key } }));
      toast.success("已删除");
      await refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }

  function createFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    const clean =
      typeof name === "string" ? name.trim().replace(/^\/+|\/+$/g, "") : "";
    if (!clean) return;
    // R2 has no real folders: navigate into the prefix; it exists once something is uploaded.
    setPrefix(`${prefix}${clean}/`);
    setFolderOpen(false);
  }

  const selectable = (key: string) =>
    mode === "file" && (!accept || mediaKindOf(key) === accept);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              {segments.length ? (
                <BreadcrumbLink render={<button type="button" onClick={() => setPrefix("")} />}>
                  根目录
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage>根目录</BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {segments.map((segment, index) => {
              const target = `${segments.slice(0, index + 1).join("/")}/`;
              const last = index === segments.length - 1;
              return (
                <Fragment key={target}>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    {last ? (
                      <BreadcrumbPage>{segment}</BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink
                        render={<button type="button" onClick={() => setPrefix(target)} />}
                      >
                        {segment}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-wrap items-center gap-2">
          {mode === "folder" && (
            <Button size="sm" disabled={!prefix} onClick={() => onSelect?.(prefix)}>
              <CheckIcon data-icon="inline-start" />
              选择当前文件夹
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setFolderOpen(true)}>
            <FolderPlusIcon data-icon="inline-start" />
            新建文件夹
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
          >
            {uploading ? <Spinner data-icon="inline-start" /> : <UploadIcon data-icon="inline-start" />}
            上传
          </Button>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            onChange={(event) => upload(event.target.files)}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="刷新"
            disabled={isFetching}
            onClick={() => refetch()}
          >
            <RefreshCwIcon />
          </Button>
        </div>
      </div>

      {isPending ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      ) : isError ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>加载失败</EmptyTitle>
            <EmptyDescription>{errorMessage(error)}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : !folders.length && !objects.length && !prefix ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderIcon />
            </EmptyMedia>
            <EmptyTitle>存储桶为空</EmptyTitle>
            <EmptyDescription>上传文件或新建文件夹开始管理资源</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>名称</TableHead>
              <TableHead className="w-24">大小</TableHead>
              <TableHead className="hidden w-44 md:table-cell">上传时间</TableHead>
              <TableHead className="w-32 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {prefix && (
              <TableRow>
                <TableCell colSpan={4}>
                  <button
                    type="button"
                    className="flex items-center gap-2 text-muted-foreground hover:text-foreground"
                    onClick={() => setPrefix(`${segments.slice(0, -1).join("/")}${segments.length > 1 ? "/" : ""}`)}
                  >
                    <CornerLeftUpIcon className="size-4" />
                    上一级
                  </button>
                </TableCell>
              </TableRow>
            )}
            {folders.map((folder) => (
              <TableRow key={folder}>
                <TableCell className="max-w-0">
                  <button
                    type="button"
                    className="flex max-w-full items-center gap-2 font-medium hover:underline"
                    onClick={() => setPrefix(folder)}
                  >
                    <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{nameOf(folder, prefix)}</span>
                  </button>
                </TableCell>
                <TableCell className="text-muted-foreground">—</TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">—</TableCell>
                <TableCell className="text-right">
                  {mode === "folder" && (
                    <Button size="xs" variant="secondary" onClick={() => onSelect?.(folder)}>
                      选择
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {objects.map((object) => {
              const kind = mediaKindOf(object.key);
              const Icon = kind ? kindIcons[kind] : FileIcon;
              return (
                <TableRow key={object.key}>
                  <TableCell className="max-w-0">
                    <div className="flex items-center gap-2">
                      <Icon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{nameOf(object.key, prefix)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatBytes(object.size)}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {formatDate(object.uploaded)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {selectable(object.key) && (
                        <Button size="xs" variant="secondary" onClick={() => onSelect?.(object.key)}>
                          选择
                        </Button>
                      )}
                      <IconAction label="预览" onClick={() => setPreviewKey(object.key)}>
                        <EyeIcon />
                      </IconAction>
                      {mode === "browse" && (
                        <>
                          <IconAction
                            label="复制路径"
                            onClick={() =>
                              navigator.clipboard
                                .writeText(object.key)
                                .then(() => toast.success("已复制路径"))
                            }
                          >
                            <CopyIcon />
                          </IconAction>
                          <IconAction label="删除" onClick={() => setDeleteKey(object.key)}>
                            <Trash2Icon />
                          </IconAction>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {!folders.length && !objects.length && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  空文件夹
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}

      {hasNextPage && (
        <Button
          variant="outline"
          className="self-center"
          disabled={isFetchingNextPage}
          onClick={() => fetchNextPage()}
        >
          {isFetchingNextPage && <Spinner data-icon="inline-start" />}
          加载更多
        </Button>
      )}

      <Dialog open={Boolean(previewKey)} onOpenChange={(open) => !open && setPreviewKey(undefined)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="truncate">{previewKey && nameOf(previewKey, prefix)}</DialogTitle>
            <DialogDescription className="truncate">{previewKey}</DialogDescription>
          </DialogHeader>
          {previewKey && <MediaPreview objectKey={previewKey} />}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteKey)} onOpenChange={(open) => !open && setDeleteKey(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除文件？</AlertDialogTitle>
            <AlertDialogDescription className="break-all">
              {deleteKey} 将从 R2 中永久删除，引用它的内容将无法播放/阅读。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleteKey) void remove(deleteKey);
                setDeleteKey(undefined);
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={folderOpen} onOpenChange={setFolderOpen}>
        <DialogContent>
          <form onSubmit={createFolder} className="flex flex-col gap-6">
            <DialogHeader>
              <DialogTitle>新建文件夹</DialogTitle>
              <DialogDescription>在 {prefix || "根目录"} 下创建，上传文件后生效</DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="folder-name">名称</FieldLabel>
                <Input id="folder-name" name="name" required autoFocus />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button type="submit">进入文件夹</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
