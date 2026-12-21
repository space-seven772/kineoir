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
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@kineoir/ui/components/avatar";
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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeftIcon, PlusIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { OptionSelect } from "@/components/membership/controls";
import { LevelBadge } from "@/components/membership/level-badge";
import { api } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/content";
import {
  formatDay,
  grantSourceLabels,
  invalidateMembership,
  isActive,
  levelsQuery,
  memberDetailQuery,
  remaining,
} from "@/lib/membership";
import { unwrap } from "@/lib/query";

export const Route = createFileRoute("/_app/membership/users/$id")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.prefetchQuery(memberDetailQuery(params.id)),
      context.queryClient.prefetchQuery(levelsQuery),
    ]),
  staticData: { title: "会员详情" },
  component: RouteComponent,
});

type Membership = { id: string; name: string; color: string | null };

function RouteComponent() {
  const { id } = Route.useParams();
  const queryClient = useQueryClient();
  const { data, isPending, isError, error } = useQuery(memberDetailQuery(id));
  const [grantLevel, setGrantLevel] = useState<string | null>();
  const [revoking, setRevoking] = useState<Membership>();

  async function run(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      toast.success(message);
      await queryClient.invalidateQueries(invalidateMembership);
    } catch (err) {
      toast.error(errorMessage(err));
      throw err;
    }
  }

  if (isPending) return <Skeleton className="h-96 w-full" />;
  if (isError)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>加载失败</EmptyTitle>
          <EmptyDescription>{errorMessage(error)}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <Avatar className="size-10">
              {data.image && <AvatarImage src={data.image} alt="" />}
              <AvatarFallback>
                {(data.name || data.email).slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <CardTitle className="truncate">
                {data.name || "未命名"}
              </CardTitle>
              <CardDescription className="truncate">
                {data.email} · 注册于 {formatDay(data.createdAt)}
              </CardDescription>
            </div>
          </div>
          <CardAction className="flex gap-2">
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link to="/membership/users" />}
            >
              <ArrowLeftIcon data-icon="inline-start" />
              返回
            </Button>
            {!data.isAnonymous && (
              <Button onClick={() => setGrantLevel(null)}>
                <PlusIcon data-icon="inline-start" />
                开通会员
              </Button>
            )}
          </CardAction>
        </CardHeader>
        <CardContent>
          {data.isAnonymous ? (
            <p className="text-sm text-muted-foreground">
              游客账号不能开通会员，请让用户先注册
            </p>
          ) : !data.memberships.length ? (
            <p className="text-sm text-muted-foreground">
              该用户还没有开通过会员
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>等级</TableHead>
                  <TableHead>到期时间</TableHead>
                  <TableHead className="w-24">状态</TableHead>
                  <TableHead className="w-40 text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.memberships.map((m) => {
                  const active = isActive(m.expiresAt);
                  return (
                    <TableRow key={m.id}>
                      <TableCell>
                        <LevelBadge level={m} muted={!active} />
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatDate(m.expiresAt)}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {remaining(m.expiresAt)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={active ? "default" : "outline"}>
                          {active ? "生效中" : "已过期"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setGrantLevel(m.id)}
                          >
                            {active ? "续期" : "重新开通"}
                          </Button>
                          {active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setRevoking(m)}
                            >
                              收回
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>开通记录</CardTitle>
          <CardDescription>最近 100 条开通、兑换、收回记录</CardDescription>
        </CardHeader>
        <CardContent>
          {!data.grants.length ? (
            <p className="text-sm text-muted-foreground">暂无记录</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">时间</TableHead>
                  <TableHead className="w-24">来源</TableHead>
                  <TableHead>等级</TableHead>
                  <TableHead className="w-20">天数</TableHead>
                  <TableHead className="w-32">到期</TableHead>
                  <TableHead className="hidden lg:table-cell">备注</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.grants.map((grant) => (
                  <TableRow key={grant.id}>
                    <TableCell className="text-sm tabular-nums">
                      {formatDate(grant.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          grant.source === "revoke"
                            ? "destructive"
                            : "secondary"
                        }
                      >
                        {grantSourceLabels[grant.source]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <LevelBadge level={grant.level} />
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {grant.source === "revoke" ? "—" : `+${grant.days}`}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">
                      {formatDay(grant.expiresAt)}
                    </TableCell>
                    <TableCell className="hidden max-w-0 text-xs text-muted-foreground lg:table-cell">
                      <div className="truncate">
                        {[
                          grant.note,
                          grant.refId && `兑换码 ${grant.refId}`,
                          grant.operator && `操作人 ${grant.operator}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={grantLevel !== undefined}
        onOpenChange={(open) => !open && setGrantLevel(undefined)}
      >
        <DialogContent className="sm:max-w-md">
          {grantLevel !== undefined && (
            <GrantForm
              initialLevelId={grantLevel}
              onSubmit={async (values) => {
                await run(
                  () =>
                    unwrap(
                      api.admin.membership.users({ id }).grants.post(values),
                    ),
                  `已开通 ${values.days} 天`,
                );
                setGrantLevel(undefined);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(revoking)}
        onOpenChange={(open) => !open && setRevoking(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>收回「{revoking?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              会员立即失效，剩余天数不予保留，操作会记录在开通记录中。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const levelId = revoking!.id;
                setRevoking(undefined);
                void run(
                  () =>
                    unwrap(
                      api.admin.membership
                        .users({ id })
                        .revoke.post({ levelId }),
                    ),
                  "已收回",
                ).catch(() => {});
              }}
            >
              收回
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const dayPresets = [7, 30, 90, 365];

function GrantForm({
  initialLevelId,
  onSubmit,
}: {
  initialLevelId: string | null;
  onSubmit: (values: {
    levelId: string;
    days: number;
    note: string | null;
  }) => Promise<void>;
}) {
  const { data: levels = [] } = useQuery(levelsQuery);
  const levelItems = levels
    .filter((level) => level.rank > 0)
    .map((level) => ({
      value: level.id,
      label: level.enabled ? level.name : `${level.name}（已停用）`,
    }));
  const [levelId, setLevelId] = useState(
    initialLevelId ?? levelItems[0]?.value ?? "",
  );
  const [days, setDays] = useState("30");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      await onSubmit({
        levelId,
        days: Number(days),
        note: note.trim() || null,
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
        <DialogTitle>开通会员</DialogTitle>
        <DialogDescription>
          已是该等级会员时在原到期时间上顺延
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="grant-level">会员等级</FieldLabel>
          <OptionSelect
            id="grant-level"
            items={levelItems}
            value={levelId}
            onValueChange={setLevelId}
            placeholder="请先创建会员等级"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="grant-days">天数</FieldLabel>
          <Input
            id="grant-days"
            type="number"
            required
            min={1}
            max={36500}
            value={days}
            onChange={(event) => setDays(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {dayPresets.map((preset) => (
              <Button
                key={preset}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDays(String(preset))}
              >
                {preset} 天
              </Button>
            ))}
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor="grant-note">备注</FieldLabel>
          <Input
            id="grant-note"
            maxLength={200}
            placeholder="如：活动赠送、线下付款"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <FieldDescription>记录在开通记录中，用户不可见</FieldDescription>
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={pending || !levelId}>
          {pending && <Spinner data-icon="inline-start" />}
          确认开通
        </Button>
      </DialogFooter>
    </form>
  );
}
