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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kineoir/ui/components/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@kineoir/ui/components/input-group";
import { ScrollArea } from "@kineoir/ui/components/scroll-area";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { toast } from "@kineoir/ui/components/sonner";
import { Spinner } from "@kineoir/ui/components/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kineoir/ui/components/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { IconAction } from "@/components/icon-action";
import { api } from "@/lib/api";
import {
  contentTypeMeta,
  errorMessage,
  tagListQuery,
  type ContentType,
  type TagRow,
} from "@/lib/content";
import { unwrap } from "@/lib/query";

export function TagManagerDialog({
  type,
  open,
  onOpenChange,
}: {
  type: ContentType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const meta = contentTypeMeta[type];
  const queryClient = useQueryClient();
  const { data, isPending, isError, error } = useQuery({
    ...tagListQuery(type),
    enabled: open,
  });
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string }>();
  const [deleting, setDeleting] = useState<TagRow>();

  // Renames and deletions change the tags shown on content rows and detail pages.
  const invalidate = (withContents: boolean) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["tags", type] }),
      withContents &&
        queryClient.invalidateQueries({ queryKey: ["contents", type] }),
      withContents && queryClient.invalidateQueries({ queryKey: ["content"] }),
    ]);

  const create = useMutation({
    mutationFn: (value: string) =>
      unwrap(api.admin.tags.post({ type, name: value })),
    onSuccess: async (row) => {
      setName("");
      toast.success(`已添加标签「${row.name}」`);
      await invalidate(false);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const rename = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      unwrap(api.admin.tags({ id: input.id }).patch({ name: input.name })),
    onSuccess: async () => {
      setEditing(undefined);
      toast.success("已重命名");
      await invalidate(true);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => unwrap(api.admin.tags({ id }).delete()),
    onSuccess: async () => {
      toast.success("已删除标签");
      await invalidate(true);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = name.trim();
    if (value) create.mutate(value);
  }

  function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const value = editing.name.trim();
    const current = data?.find((tag) => tag.id === editing.id);
    if (!value || value === current?.name) {
      setEditing(undefined);
      return;
    }
    rename.mutate({ id: editing.id, name: value });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{meta.label}标签管理</DialogTitle>
          <DialogDescription>
            标签仅用于{meta.label}，重命名或删除会同步到所有相关{meta.label}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submitCreate}>
          <InputGroup>
            <InputGroupInput
              aria-label="新标签名称"
              placeholder="输入新标签名称，回车添加"
              maxLength={30}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                type="submit"
                disabled={!name.trim() || create.isPending}
              >
                {create.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <PlusIcon data-icon="inline-start" />
                )}
                添加
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </form>
        {isPending ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        ) : isError ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>加载失败</EmptyTitle>
              <EmptyDescription>{errorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : !data.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>暂无标签</EmptyTitle>
              <EmptyDescription>在上方输入名称添加第一个标签</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="max-h-96">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead className="w-24">使用</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((tag) => (
                  <TableRow key={tag.id}>
                    {editing?.id === tag.id ? (
                      <TableCell colSpan={3}>
                        <form onSubmit={submitRename}>
                          <InputGroup>
                            <InputGroupInput
                              autoFocus
                              aria-label="标签名称"
                              maxLength={30}
                              value={editing.name}
                              onChange={(event) =>
                                setEditing({
                                  id: tag.id,
                                  name: event.target.value,
                                })
                              }
                              onKeyDown={(event) =>
                                event.key === "Escape" && setEditing(undefined)
                              }
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupButton
                                type="submit"
                                size="icon-xs"
                                aria-label="保存"
                                disabled={rename.isPending}
                              >
                                {rename.isPending ? <Spinner /> : <CheckIcon />}
                              </InputGroupButton>
                              <InputGroupButton
                                type="button"
                                size="icon-xs"
                                aria-label="取消"
                                onClick={() => setEditing(undefined)}
                              >
                                <XIcon />
                              </InputGroupButton>
                            </InputGroupAddon>
                          </InputGroup>
                        </form>
                      </TableCell>
                    ) : (
                      <>
                        <TableCell>
                          <Badge variant="outline">{tag.name}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {tag.contentCount} 部
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <IconAction
                              label="重命名"
                              onClick={() =>
                                setEditing({ id: tag.id, name: tag.name })
                              }
                            >
                              <PencilIcon />
                            </IconAction>
                            <IconAction
                              label="删除"
                              onClick={() => setDeleting(tag)}
                            >
                              <Trash2Icon />
                            </IconAction>
                          </div>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        )}
      </DialogContent>
      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(value) => !value && setDeleting(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除标签「{deleting?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.contentCount
                ? `将从 ${deleting.contentCount} 部${meta.label}中移除该标签。`
                : `暂无${meta.label}使用该标签。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (deleting) remove.mutate(deleting.id);
                setDeleting(undefined);
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
