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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@kineoir/ui/components/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@kineoir/ui/components/field";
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
import { Textarea } from "@kineoir/ui/components/textarea";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "@kineoir/ui/components/sonner";
import { IconAction } from "@/components/icon-action";
import { enabledItems, OptionSelect } from "@/components/membership/controls";
import { LevelBadge } from "@/components/membership/level-badge";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/content";
import {
  invalidateMembership,
  levelsQuery,
  type LevelRow,
} from "@/lib/membership";
import { unwrap } from "@/lib/query";

export const Route = createFileRoute("/_app/membership/levels")({
  loader: ({ context }) => context.queryClient.prefetchQuery(levelsQuery),
  staticData: { title: "会员等级" },
  component: RouteComponent,
});

type LevelValues = {
  name: string;
  rank: number;
  description: string | null;
  benefits: string | null;
  color: string | null;
  enabled: boolean;
};

function RouteComponent() {
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery(levelsQuery);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<LevelRow>();
  const [deleting, setDeleting] = useState<LevelRow>();

  async function save(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      toast.success(message);
      await queryClient.invalidateQueries(invalidateMembership);
    } catch (err) {
      toast.error(errorMessage(err));
      throw err;
    }
  }

  const nextRank = Math.max(0, ...(data ?? []).map((level) => level.rank)) + 10;

  return (
    <Card>
      <CardHeader>
        <CardTitle>会员等级</CardTitle>
        <CardDescription>
          序号越大等级越高，高等级可观看所有低等级内容；序号 0
          为默认等级（所有用户），不可删除
        </CardDescription>
        <CardAction>
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            新建等级
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">序号</TableHead>
                <TableHead>等级</TableHead>
                <TableHead className="hidden lg:table-cell">权益</TableHead>
                <TableHead className="w-20">套餐</TableHead>
                <TableHead className="w-20">内容</TableHead>
                <TableHead className="w-24">有效会员</TableHead>
                <TableHead className="w-20">状态</TableHead>
                <TableHead className="w-24 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.map((level) => (
                <TableRow key={level.id}>
                  <TableCell className="tabular-nums">{level.rank}</TableCell>
                  <TableCell className="max-w-0">
                    <LevelBadge level={level} muted={!level.enabled} />
                    {level.description && (
                      <div className="mt-1 truncate text-xs text-muted-foreground">
                        {level.description}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="hidden max-w-0 text-xs text-muted-foreground lg:table-cell">
                    <div className="line-clamp-2 whitespace-pre-line">
                      {level.benefits}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {level.rank > 0 ? level.planCount : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {level.rank > 0 ? level.contentCount : "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {level.rank > 0 ? level.memberCount : "全部用户"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={level.enabled ? "default" : "outline"}>
                      {level.enabled ? "启用" : "停用"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <IconAction
                        label="编辑"
                        onClick={() => setEditing(level)}
                      >
                        <PencilIcon />
                      </IconAction>
                      {level.rank > 0 && (
                        <IconAction
                          label="删除"
                          onClick={() => setDeleting(level)}
                        >
                          <Trash2Icon />
                        </IconAction>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <LevelFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultRank={nextRank}
        onSubmit={(values) =>
          save(
            () => unwrap(api.admin.membership.levels.post(values)),
            "已创建等级",
          )
        }
      />
      <LevelFormDialog
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(undefined)}
        initial={editing}
        defaultRank={nextRank}
        onSubmit={(values) =>
          save(
            () =>
              unwrap(
                api.admin.membership.levels({ id: editing!.id }).patch(values),
              ),
            "已保存",
          )
        }
      />
      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除等级「{deleting?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              仍被内容、套餐、兑换码或会员记录使用的等级不能删除，可改为停用（停用后不再展示和售卖，已有会员不受影响）。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const id = deleting!.id;
                setDeleting(undefined);
                void save(
                  () => unwrap(api.admin.membership.levels({ id }).delete()),
                  "已删除",
                ).catch(() => {});
              }}
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function LevelFormDialog({
  open,
  onOpenChange,
  initial,
  defaultRank,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: LevelRow;
  defaultRank: number;
  onSubmit: (values: LevelValues) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <LevelForm
            initial={initial}
            defaultRank={defaultRank}
            onSubmit={async (values) => {
              await onSubmit(values);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function LevelForm({
  initial,
  defaultRank,
  onSubmit,
}: {
  initial?: LevelRow;
  defaultRank: number;
  onSubmit: (values: LevelValues) => Promise<void>;
}) {
  const isDefault = initial?.rank === 0;
  const [name, setName] = useState(initial?.name ?? "");
  const [rank, setRank] = useState(String(initial?.rank ?? defaultRank));
  const [color, setColor] = useState(initial?.color ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [benefits, setBenefits] = useState(initial?.benefits ?? "");
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit({
        name: name.trim(),
        rank: Number(rank),
        color: color.trim() || null,
        description: description.trim() || null,
        benefits: benefits.trim() || null,
        enabled,
      });
    } catch {
      // Toast already shown; keep the dialog open.
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <DialogHeader>
        <DialogTitle>{initial ? "编辑等级" : "新建等级"}</DialogTitle>
        <DialogDescription>内容的观看权限按等级序号比较</DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="level-name">名称</FieldLabel>
            <Input
              id="level-name"
              required
              maxLength={30}
              placeholder="标准会员"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="level-rank">序号</FieldLabel>
            <Input
              id="level-rank"
              type="number"
              required
              min={isDefault ? 0 : 1}
              max={10000}
              disabled={isDefault}
              value={rank}
              onChange={(event) => setRank(event.target.value)}
            />
            <FieldDescription>
              {isDefault ? "默认等级固定为 0" : "建议间隔 10，方便插入新等级"}
            </FieldDescription>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="level-description">简介</FieldLabel>
          <Input
            id="level-description"
            maxLength={500}
            placeholder="解锁 VIP 电影与常规会员剧集"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="level-benefits">权益</FieldLabel>
          <Textarea
            id="level-benefits"
            rows={4}
            maxLength={2000}
            placeholder={"解锁普通 VIP 电影\n解锁常规会员剧集"}
            value={benefits}
            onChange={(event) => setBenefits(event.target.value)}
          />
          <FieldDescription>每行一条，展示在前台会员中心</FieldDescription>
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="level-color">标识颜色</FieldLabel>
            <div className="flex gap-2">
              <input
                type="color"
                aria-label="选择颜色"
                className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent"
                value={color || "#f59e0b"}
                onChange={(event) => setColor(event.target.value)}
              />
              <Input
                id="level-color"
                maxLength={20}
                placeholder="#f59e0b"
                value={color}
                onChange={(event) => setColor(event.target.value)}
              />
            </div>
          </Field>
          <Field>
            <FieldLabel htmlFor="level-enabled">状态</FieldLabel>
            <OptionSelect
              id="level-enabled"
              items={enabledItems}
              value={enabled ? "on" : "off"}
              onValueChange={(value) => setEnabled(value === "on")}
            />
          </Field>
        </div>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner data-icon="inline-start" />}
          {initial ? "保存" : "创建"}
        </Button>
      </DialogFooter>
    </form>
  );
}
