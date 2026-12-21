import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/query";

export type LevelSummary = {
  id?: string;
  name: string;
  rank: number;
  color: string | null;
};

export const membershipLevelsQuery = queryOptions({
  queryKey: ["membership", "levels"],
  queryFn: () => unwrap(api.membership.levels.get()),
  staleTime: 5 * 60_000,
});

// Only for signed-in (non-anonymous) users; guests are always the default level.
const fetchMine = () => unwrap(api.membership.me.get());
export type MyMembership = Awaited<ReturnType<typeof fetchMine>>;

export const myMembershipQuery = queryOptions({
  queryKey: ["membership", "me"],
  queryFn: fetchMine,
});

export const formatPrice = (cents: number) =>
  `¥${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export const formatDay = (value: Date | string) =>
  new Date(value).toLocaleDateString("zh-CN");

export const daysLeft = (expiresAt: Date | string) =>
  Math.max(
    0,
    Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000),
  );

// "月卡 · 30 天" style hint; `durationDays` of 30/90/365 read better as months/years.
export function durationLabel(days: number) {
  if (days % 365 === 0) return `${days / 365} 年`;
  if (days % 30 === 0) return `${days / 30} 个月`;
  return `${days} 天`;
}

// Per-day price of a plan, for "低至 ¥0.68/天" hints.
export const perDay = (cents: number, days: number) =>
  `¥${(cents / 100 / days).toFixed(2)}/天`;
