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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@kineoir/ui/components/input-group";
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
import { Textarea } from "@kineoir/ui/components/textarea";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  CopyIcon,
  DownloadIcon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { IconAction } from "@/components/icon-action";
import { OptionSelect, Pager } from "@/components/membership/controls";
import { LevelBadge } from "@/components/membership/level-badge";
import { api } from "@/lib/api";
import { errorMessage, formatDate } from "@/lib/content";
import {
  codeBatchesQuery,
  codeListQuery,
  codeStatusMeta,
  codeStatusOf,
  formatCode,
  formatDay,
  invalidateMembership,
  parseCodeListSearch,
  plansQuery,
  type CodeRow,
  isCodeStatus,
} from "@/lib/membership";
import { unwrap } from "@/lib/query";

export const Route = createFileRoute("/_app/membership/codes")({
  validateSearch: parseCodeListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.prefetchQuery(codeListQuery(deps)),
      context.queryClient.prefetchQuery(codeBatchesQuery),
    ]),
  staticData: { title: "兑换码" },
  component: RouteComponent,
});

const statusItems = [
  { value: "all", label: "全部状态" },
  ...Object.entries(codeStatusMeta).map(([value, meta]) => ({
    value,
    label: meta.label,
  })),
];

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows
    .map((row) =>
      row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("已复制");
  } catch {
    toast.error("复制失败，请手动选择复制");
  }
}

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({
    ...codeListQuery(search),
    placeholderData: keepPreviousData,
  });
  const { data: batches = [] } = useQuery(codeBatchesQuery);
  const [q, setQ] = useState(search.q ?? "");
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generated, setGenerated] = useState<{
    batch: string;
    codes: string[];
  }>();
  const [deleting, setDeleting] = useState<CodeRow>();
  const [exporting, setExporting] = useState(false);
  const page = search.page ?? 1;
  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  const batchItems = [
    { value: "all", label: "全部批次" },
    ...batches.map((row) => ({
      value: row.batch,
      label: `${row.batch}（${row.used}/${row.total}）`,
    })),
  ];

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void navigate({
      search: {
        ...search,
        q: q.replace(/[^0-9a-z]/gi, "") || undefined,
        page: undefined,
      },
    });
  }

  // Exports every code matching the current filters (up to 1000 per request).
  async function exportCsv() {
    setExporting(true);
    try {
      const rows: CodeRow[] = [];
      for (let next = 1; ; next++) {
        const result = await unwrap(
          api.admin.membership.codes.get({
            query: { ...search, page: next, pageSize: 1000 },
          }),
        );
        rows.push(...result.items);
        if (rows.length >= result.total || !result.items.length) break;
      }
      downloadCsv(`兑换码-${search.batch ?? "全部"}.csv`, [
        [
          "兑换码",
          "批次",
          "等级",
          "天数",
          "状态",
          "使用者",
          "使用时间",
          "有效期至",
        ],
        ...rows.map((row) => [
          formatCode(row.code),
          row.batch,
          row.level.name,
          String(row.days),
          codeStatusMeta[codeStatusOf(row)].label,
          row.usedBy ?? "",
          row.usedAt ? formatDate(row.usedAt) : "",
          row.expiresAt ? formatDay(row.expiresAt) : "长期",
        ]),
      ]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>兑换码</CardTitle>
        <CardDescription>
          按套餐批量生成，用户在前台会员中心输入兑换码即可开通对应会员；每个码只能使用一次
        </CardDescription>
        <CardAction className="flex gap-2">
          <Button
            variant="outline"
            disabled={exporting || !data?.total}
            onClick={exportCsv}
          >
            {exporting ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <DownloadIcon data-icon="inline-start" />
            )}
            导出
          </Button>
          <Button onClick={() => setGenerateOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            生成兑换码
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleSearch} className="w-full sm:w-64">
            <InputGroup>
              <InputGroupInput
                placeholder="搜索兑换码"
                value={q}
                onChange={(event) => setQ(event.target.value)}
              />
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
            </InputGroup>
          </form>
          <OptionSelect
            className="w-56"
            items={batchItems}
            value={search.batch ?? "all"}
            onValueChange={(value) =>
              navigate({
                search: {
                  ...search,
                  batch: value === "all" ? undefined : value,
                  page: undefined,
                },
              })
            }
          />
          <OptionSelect
            className="w-32"
            items={statusItems}
            value={search.status ?? "all"}
            onValueChange={(value) =>
              navigate({
                search: {
                  ...search,
                  status: isCodeStatus(value) ? value : undefined,
                  page: undefined,
                },
              })
            }
          />
          {data && (
            <span className="ml-auto text-sm text-muted-foreground">
              共 {data.total} 个
            </span>
          )}
        </div>
        {isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : !data?.items.length ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>没有兑换码</EmptyTitle>
              <EmptyDescription>
                点击「生成兑换码」按套餐批量生成
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>兑换码</TableHead>
                <TableHead className="hidden md:table-cell">批次</TableHead>
                <TableHead>权益</TableHead>
                <TableHead className="w-24">状态</TableHead>
                <TableHead className="hidden lg:table-cell">使用者</TableHead>
                <TableHead className="hidden w-28 lg:table-cell">
                  有效期至
                </TableHead>
                <TableHead className="w-24 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((row) => {
                const status = codeStatusOf(row);
                const meta = codeStatusMeta[status];
                return (
                  <TableRow key={row.code}>
                    <TableCell className="font-mono text-sm">
                      {formatCode(row.code)}
                    </TableCell>
                    <TableCell className="hidden max-w-0 truncate text-sm md:table-cell">
                      {row.batch}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5">
                        <LevelBadge level={row.level} />
                        <span className="text-xs text-muted-foreground">
                          {row.days} 天
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="hidden max-w-0 text-xs text-muted-foreground lg:table-cell">
                      {row.usedAt && (
                        <div className="truncate">
                          {row.usedBy ?? "已注销用户"} ·{" "}
                          {formatDate(row.usedAt)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">
                      {row.expiresAt ? formatDay(row.expiresAt) : "长期"}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <IconAction
                          label="复制"
                          onClick={() => copy(formatCode(row.code))}
                        >
                          <CopyIcon />
                        </IconAction>
                        <IconAction
                          label="删除"
                          disabled={status === "used"}
                          onClick={() => setDeleting(row)}
                        >
                          <Trash2Icon />
                        </IconAction>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <Pager
          page={page}
          totalPages={totalPages}
          onPage={(next) => navigate({ search: { ...search, page: next } })}
        />
      </CardContent>

      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent className="sm:max-w-md">
          {generateOpen && (
            <GenerateForm
              onGenerated={async (result) => {
                setGenerateOpen(false);
                setGenerated(result);
                await queryClient.invalidateQueries(invalidateMembership);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(generated)}
        onOpenChange={(open) => !open && setGenerated(undefined)}
      >
        <DialogContent className="sm:max-w-lg">
          {generated && (
            <>
              <DialogHeader>
                <DialogTitle>
                  已生成 {generated.codes.length} 个兑换码
                </DialogTitle>
                <DialogDescription>
                  批次「{generated.batch}」，之后也可在列表中按批次筛选导出
                </DialogDescription>
              </DialogHeader>
              <Textarea
                readOnly
                rows={10}
                className="font-mono text-sm"
                value={generated.codes.map(formatCode).join("\n")}
              />
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    copy(generated.codes.map(formatCode).join("\n"))
                  }
                >
                  <CopyIcon data-icon="inline-start" />
                  复制全部
                </Button>
                <Button
                  onClick={() =>
                    downloadCsv(`兑换码-${generated.batch}.csv`, [
                      ["兑换码"],
                      ...generated.codes.map((code) => [formatCode(code)]),
                    ])
                  }
                >
                  <DownloadIcon data-icon="inline-start" />
                  下载 CSV
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除兑换码？</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && formatCode(deleting.code)}{" "}
              删除后无法再兑换；已使用的兑换码不能删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                const code = deleting!.code;
                setDeleting(undefined);
                try {
                  await unwrap(api.admin.membership.codes({ code }).delete());
                  toast.success("已删除");
                  await queryClient.invalidateQueries(invalidateMembership);
                } catch (err) {
                  toast.error(errorMessage(err));
                }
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

const today = () => new Date().toISOString().slice(0, 10);

function GenerateForm({
  onGenerated,
}: {
  onGenerated: (result: { batch: string; codes: string[] }) => Promise<void>;
}) {
  const { data: plans = [] } = useQuery(plansQuery);
  const planItems = plans.map((plan) => ({
    value: plan.id,
    label: `${plan.level.name} · ${plan.name}（${plan.durationDays} 天）${plan.enabled ? "" : " · 已下架"}`,
  }));
  const [planId, setPlanId] = useState(planItems[0]?.value ?? "");
  const [count, setCount] = useState("10");
  const [batch, setBatch] = useState(`${today()} 兑换码`);
  const [expiresOn, setExpiresOn] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const result = await unwrap(
        api.admin.membership.codes.post({
          planId,
          count: Number(count),
          batch: batch.trim(),
          // End of the chosen local day.
          expiresAt: expiresOn
            ? new Date(`${expiresOn}T23:59:59`).getTime()
            : null,
        }),
      );
      await onGenerated(result);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <DialogHeader>
        <DialogTitle>生成兑换码</DialogTitle>
        <DialogDescription>
          兑换码按生成时套餐的等级和天数开通，之后修改套餐不影响已生成的码
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="code-plan">套餐</FieldLabel>
          <OptionSelect
            id="code-plan"
            items={planItems}
            value={planId}
            onValueChange={setPlanId}
            placeholder="请先创建会员套餐"
          />
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="code-count">数量</FieldLabel>
            <Input
              id="code-count"
              type="number"
              required
              min={1}
              max={1000}
              value={count}
              onChange={(event) => setCount(event.target.value)}
            />
            <FieldDescription>单次最多 1000 个</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="code-expires">有效期至</FieldLabel>
            <Input
              id="code-expires"
              type="date"
              min={today()}
              value={expiresOn}
              onChange={(event) => setExpiresOn(event.target.value)}
            />
            <FieldDescription>留空则长期有效</FieldDescription>
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="code-batch">批次名称</FieldLabel>
          <Input
            id="code-batch"
            required
            maxLength={50}
            value={batch}
            onChange={(event) => setBatch(event.target.value)}
          />
          <FieldDescription>
            用于区分渠道或活动，便于筛选和导出
          </FieldDescription>
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="submit" disabled={pending || !planId}>
          {pending && <Spinner data-icon="inline-start" />}
          生成
        </Button>
      </DialogFooter>
    </form>
  );
}
