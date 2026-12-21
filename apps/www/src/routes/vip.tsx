import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { Card, CardContent } from "@kineoir/ui/components/card";
import { Input } from "@kineoir/ui/components/input";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { toast } from "@kineoir/ui/components/sonner";
import { Spinner } from "@kineoir/ui/components/spinner";
import { cn } from "@kineoir/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckIcon, CrownIcon, TicketIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import {
  daysLeft,
  durationLabel,
  formatDay,
  formatPrice,
  membershipLevelsQuery,
  myMembershipQuery,
  perDay,
  type MyMembership,
} from "@/lib/membership";
import { errorMessage, meQuery, unwrap } from "@/lib/query";

export const Route = createFileRoute("/vip")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(membershipLevelsQuery),
  component: Vip,
});

function Vip() {
  const { data: user } = useQuery(meQuery);
  const guest = !user || !!user.isAnonymous;
  const { data: levels, isLoading } = useQuery(membershipLevelsQuery);
  const { data: mine } = useQuery({ ...myMembershipQuery, enabled: !guest });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-amber-500/20 via-amber-500/5 to-transparent p-6 md:p-10">
        <CrownIcon className="absolute -top-6 -right-6 -z-10 size-40 rotate-12 text-amber-500/10" />
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            会员中心
          </h1>
          <MyStatus guest={guest} mine={mine} />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-heading text-xl font-semibold">会员权益</h2>
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-4",
              (levels?.length ?? 0) > 2 ? "md:grid-cols-3" : "md:grid-cols-2",
            )}
          >
            {levels?.map((level) => {
              const current =
                !guest &&
                !!mine &&
                (mine.level?.id ?? null) === (level.rank > 0 ? level.id : null);
              return (
                <Card
                  key={level.id}
                  className={cn(current && "ring-2 ring-amber-500")}
                >
                  <CardContent className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className="flex items-center gap-2 font-heading text-lg font-semibold"
                        style={
                          level.rank > 0
                            ? { color: level.color ?? "#f59e0b" }
                            : undefined
                        }
                      >
                        {level.rank > 0 && <CrownIcon className="size-5" />}
                        {level.name}
                      </h3>
                      {current && <Badge>当前等级</Badge>}
                      {level.rank === 0 && (
                        <Badge variant="outline">免费</Badge>
                      )}
                    </div>
                    {level.description && (
                      <p className="text-sm text-muted-foreground">
                        {level.description}
                      </p>
                    )}
                    {level.benefits.length > 0 && (
                      <ul className="flex flex-col gap-2 text-sm">
                        {level.benefits.map((benefit) => (
                          <li key={benefit} className="flex items-start gap-2">
                            <CheckIcon className="mt-0.5 size-4 shrink-0 text-amber-500" />
                            {benefit}
                          </li>
                        ))}
                      </ul>
                    )}
                    {level.plans.length > 0 && (
                      <div className="mt-auto grid grid-cols-2 gap-2 pt-2 sm:grid-cols-3">
                        {level.plans.map((plan) => (
                          <div
                            key={plan.id}
                            className="flex flex-col items-center gap-0.5 rounded-xl border px-2 py-3 text-center"
                          >
                            <span className="text-sm font-medium">
                              {plan.name}
                            </span>
                            <span className="font-heading text-xl font-semibold text-amber-500 tabular-nums">
                              {formatPrice(plan.priceCents)}
                            </span>
                            {plan.originalPriceCents != null &&
                              plan.originalPriceCents > plan.priceCents && (
                                <span className="text-xs text-muted-foreground line-through tabular-nums">
                                  {formatPrice(plan.originalPriceCents)}
                                </span>
                              )}
                            <span className="text-[11px] text-muted-foreground">
                              {durationLabel(plan.durationDays)} ·{" "}
                              {perDay(plan.priceCents, plan.durationDays)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          在线购买即将开放，目前可通过兑换码开通会员。多次开通同一等级时有效期自动顺延。
        </p>
      </section>

      <RedeemForm guest={guest} />
    </div>
  );
}

function MyStatus({ guest, mine }: { guest: boolean; mine?: MyMembership }) {
  if (guest)
    return (
      <p className="text-sm text-muted-foreground">
        <Link
          to="/login"
          search={{ redirect: "/vip" }}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          登录
        </Link>
        后查看会员状态、使用兑换码开通会员
      </p>
    );
  if (!mine) return <Skeleton className="h-5 w-48" />;
  if (!mine.level)
    return (
      <p className="text-sm text-muted-foreground">
        你目前是普通会员，可观看全部免费内容
      </p>
    );
  return (
    <div className="flex flex-col gap-1 text-sm">
      {mine.memberships.map((membership) => (
        <p key={membership.id}>
          <span
            className="font-semibold"
            style={{ color: membership.color ?? "#f59e0b" }}
          >
            {membership.name}
          </span>
          <span className="text-muted-foreground">
            {" "}
            · {formatDay(membership.expiresAt)} 到期，剩余{" "}
            {daysLeft(membership.expiresAt)} 天
          </span>
        </p>
      ))}
    </div>
  );
}

function RedeemForm({ guest }: { guest: boolean }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const redeem = useMutation({
    mutationFn: (value: string) =>
      unwrap(api.membership.redeem.post({ code: value })),
    onSuccess: async (result) => {
      setCode("");
      toast.success(
        `兑换成功：${result.level.name} +${result.days} 天，${formatDay(result.expiresAt)} 到期`,
      );
      // Locked episodes and member media depend on the viewer's level.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["membership"] }),
        queryClient.invalidateQueries({ queryKey: ["content"] }),
      ]);
    },
    onError: (error) => toast.error(errorMessage(error, "兑换失败，请重试")),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (code.trim()) redeem.mutate(code.trim());
  }

  return (
    <section id="redeem" className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 font-heading text-xl font-semibold">
        <TicketIcon className="size-5" />
        兑换码
      </h2>
      <Card>
        <CardContent>
          {guest ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                登录后才能使用兑换码
              </p>
              <Button
                render={<Link to="/login" search={{ redirect: "/vip" }} />}
                nativeButton={false}
              >
                登录
              </Button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <Input
                aria-label="兑换码"
                placeholder="输入兑换码，如 ABCD-EFGH-JKMN-PQRS"
                autoComplete="off"
                maxLength={64}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                className="font-mono uppercase sm:flex-1"
              />
              <Button type="submit" disabled={!code.trim() || redeem.isPending}>
                {redeem.isPending && <Spinner data-icon="inline-start" />}
                立即兑换
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
