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
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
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
  formatPrice,
  invalidateMembership,
  levelsQuery,
  plansQuery,
  type PlanRow,
} from "@/lib/membership";
import { unwrap } from "@/lib/query";

export const Route = createFileRoute("/_app/membership/plans")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.prefetchQuery(plansQuery),
      context.queryClient.prefetchQuery(levelsQuery),
    ]),
  staticData: { title: "会员套餐" },
  component: RouteComponent,
});

type PlanValues = {
  levelId: string;
  name: string;
  durationDays: number;
  priceCents: number;
  originalPriceCents: number | null;
  enabled: boolean;
  sort: number;
};

const durationPresets = [
  { label: "月卡", days: 30 },
  { label: "季卡", days: 90 },
  { label: "半年卡", days: 180 },
  { label: "年卡", days: 365 },
];

function RouteComponent() {
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery(plansQuery);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<PlanRow>();
  const [deleting, setDeleting] = useState<PlanRow>();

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

  return (
    <Card>
      <CardHeader>
        <CardTitle>会员套餐</CardTitle>
        <CardDescription>
          每个套餐对应一个会员等级和时长（如月卡 30
          天），启用的套餐展示在前台会员中心，也可用于生成兑换码
        </CardDescription>
        <CardAction>
          <Button onClick={() => setCreateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            新建套餐
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <Skeleton className="h-48 w-full" />
        ) : !data?.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>还没有套餐</EmptyTitle>
              <EmptyDescription>
                为会员等级创建月卡、季卡、年卡等套餐
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>套餐</TableHead>
                <TableHead>等级</TableHead>
                <TableHead className="w-24">时长</TableHead>
                <TableHead className="w-32">价格</TableHead>
                <TableHead className="w-20">排序</TableHead>
                <TableHead className="w-20">状态</TableHead>
                <TableHead className="w-24 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((plan) => (
                <TableRow key={plan.id}>
                  <TableCell className="font-medium">{plan.name}</TableCell>
                  <TableCell>
                    <LevelBadge level={plan.level} />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {plan.durationDays} 天
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {formatPrice(plan.priceCents)}
                    {plan.originalPriceCents != null &&
                      plan.originalPriceCents > plan.priceCents && (
                        <span className="ml-1.5 text-xs text-muted-foreground line-through">
                          {formatPrice(plan.originalPriceCents)}
                        </span>
                      )}
                  </TableCell>
                  <TableCell className="tabular-nums">{plan.sort}</TableCell>
                  <TableCell>
                    <Badge variant={plan.enabled ? "default" : "outline"}>
                      {plan.enabled ? "上架" : "下架"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <IconAction label="编辑" onClick={() => setEditing(plan)}>
                        <PencilIcon />
                      </IconAction>
                      <IconAction
                        label="删除"
                        onClick={() => setDeleting(plan)}
                      >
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

      <PlanFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={(values) =>
          save(
            () => unwrap(api.admin.membership.plans.post(values)),
            "已创建套餐",
          )
        }
      />
      <PlanFormDialog
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(undefined)}
        initial={editing}
        onSubmit={(values) =>
          save(
            () =>
              unwrap(
                api.admin.membership.plans({ id: editing!.id }).patch(values),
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
            <AlertDialogTitle>删除套餐「{deleting?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              已生成的兑换码不受影响，仍按生成时的等级和天数兑换。只想暂停售卖时请改为下架。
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
                  () => unwrap(api.admin.membership.plans({ id }).delete()),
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

function PlanFormDialog({
  open,
  onOpenChange,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: PlanRow;
  onSubmit: (values: PlanValues) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && (
          <PlanForm
            initial={initial}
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

const yuan = (cents: number | null | undefined) =>
  cents == null ? "" : String(cents / 100);
const cents = (value: string) => Math.round(Number(value) * 100);

function PlanForm({
  initial,
  onSubmit,
}: {
  initial?: PlanRow;
  onSubmit: (values: PlanValues) => Promise<void>;
}) {
  const { data: levels = [] } = useQuery(levelsQuery);
  const levelItems = levels
    .filter((level) => level.rank > 0)
    .map((level) => ({
      value: level.id,
      label: level.enabled ? level.name : `${level.name}（已停用）`,
    }));
  const [levelId, setLevelId] = useState(
    initial?.levelId ?? levelItems[0]?.value ?? "",
  );
  const [name, setName] = useState(initial?.name ?? "月卡");
  const [days, setDays] = useState(String(initial?.durationDays ?? 30));
  const [price, setPrice] = useState(yuan(initial?.priceCents));
  const [originalPrice, setOriginalPrice] = useState(
    yuan(initial?.originalPriceCents),
  );
  const [sort, setSort] = useState(String(initial?.sort ?? 0));
  const [enabled, setEnabled] = useState(initial?.enabled ?? true);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit({
        levelId,
        name: name.trim(),
        durationDays: Number(days),
        priceCents: cents(price),
        originalPriceCents: originalPrice.trim() ? cents(originalPrice) : null,
        sort: Number(sort) || 0,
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
        <DialogTitle>{initial ? "编辑套餐" : "新建套餐"}</DialogTitle>
        <DialogDescription>
          价格以元为单位，暂用于展示和兑换码，在线支付接入后用于下单
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="plan-level">会员等级</FieldLabel>
          <OptionSelect
            id="plan-level"
            items={levelItems}
            value={levelId}
            onValueChange={setLevelId}
            placeholder="请先创建会员等级"
          />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="plan-name">名称</FieldLabel>
            <Input
              id="plan-name"
              required
              maxLength={30}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="plan-days">时长（天）</FieldLabel>
            <Input
              id="plan-days"
              type="number"
              required
              min={1}
              max={36500}
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          {durationPresets.map((preset) => (
            <Button
              key={preset.label}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setName(preset.label);
                setDays(String(preset.days));
              }}
            >
              {preset.label} · {preset.days} 天
            </Button>
          ))}
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="plan-price">售价（元）</FieldLabel>
            <Input
              id="plan-price"
              type="number"
              required
              min={0}
              step={0.01}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="plan-original">原价（元）</FieldLabel>
            <Input
              id="plan-original"
              type="number"
              min={0}
              step={0.01}
              value={originalPrice}
              onChange={(event) => setOriginalPrice(event.target.value)}
            />
            <FieldDescription>选填，高于售价时显示划线价</FieldDescription>
          </Field>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="plan-sort">排序</FieldLabel>
            <Input
              id="plan-sort"
              type="number"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            />
            <FieldDescription>数字小的排在前面</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="plan-enabled">状态</FieldLabel>
            <OptionSelect
              id="plan-enabled"
              items={enabledItems.map((item) => ({
                ...item,
                label: item.value === "on" ? "上架" : "下架",
              }))}
              value={enabled ? "on" : "off"}
              onValueChange={(value) => setEnabled(value === "on")}
            />
          </Field>
        </div>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={pending || !levelId}>
          {pending && <Spinner data-icon="inline-start" />}
          {initial ? "保存" : "创建"}
        </Button>
      </DialogFooter>
    </form>
  );
}
