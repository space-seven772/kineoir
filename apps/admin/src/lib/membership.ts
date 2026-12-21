import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/query";

const fetchLevels = () => unwrap(api.admin.membership.levels.get());
const fetchPlans = () => unwrap(api.admin.membership.plans.get());

export type LevelRow = Awaited<ReturnType<typeof fetchLevels>>[number];
export type PlanRow = Awaited<ReturnType<typeof fetchPlans>>[number];

export const levelsQuery = queryOptions({
  queryKey: ["membership", "levels"],
  queryFn: fetchLevels,
});

export const plansQuery = queryOptions({
  queryKey: ["membership", "plans"],
  queryFn: fetchPlans,
});

export type MemberListSearch = { q?: string; members?: boolean; page?: number };

const positivePage = (value: unknown) => {
  const page = Number(value);
  return Number.isInteger(page) && page > 1 ? page : undefined;
};

export const parseMemberListSearch = (
  search: Record<string, unknown>,
): MemberListSearch => ({
  q: typeof search.q === "string" && search.q ? search.q : undefined,
  members:
    search.members === true || search.members === "true" ? true : undefined,
  page: positivePage(search.page),
});

const fetchUsers = (search: MemberListSearch) =>
  unwrap(
    api.admin.membership.users.get({ query: { pageSize: 20, ...search } }),
  );
export type MemberRow = Awaited<ReturnType<typeof fetchUsers>>["items"][number];

export const memberListQuery = (search: MemberListSearch) =>
  queryOptions({
    queryKey: ["membership", "users", search],
    queryFn: () => fetchUsers(search),
  });

export const memberDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ["membership", "user", id],
    queryFn: () => unwrap(api.admin.membership.users({ id }).get()),
  });

export const codeStatusMeta = {
  unused: { label: "未使用", variant: "default" },
  used: { label: "已使用", variant: "secondary" },
  expired: { label: "已过期", variant: "outline" },
} as const;
export type CodeStatus = keyof typeof codeStatusMeta;
export function isCodeStatus(value: unknown): value is CodeStatus {
  return typeof value === "string" && Object.hasOwn(codeStatusMeta, value);
}

export type CodeListSearch = {
  batch?: string;
  status?: CodeStatus;
  q?: string;
  page?: number;
};

export const parseCodeListSearch = (
  search: Record<string, unknown>,
): CodeListSearch => ({
  batch:
    typeof search.batch === "string" && search.batch ? search.batch : undefined,
  status: isCodeStatus(search.status) ? search.status : undefined,
  q: typeof search.q === "string" && search.q ? search.q : undefined,
  page: positivePage(search.page),
});

const fetchCodes = (search: CodeListSearch) =>
  unwrap(
    api.admin.membership.codes.get({ query: { pageSize: 50, ...search } }),
  );
export type CodeRow = Awaited<ReturnType<typeof fetchCodes>>["items"][number];

export const codeListQuery = (search: CodeListSearch) =>
  queryOptions({
    queryKey: ["membership", "codes", search],
    queryFn: () => fetchCodes(search),
  });

export const codeBatchesQuery = queryOptions({
  queryKey: ["membership", "codes", "batches"],
  queryFn: () => unwrap(api.admin.membership.codes.batches.get()),
});

export const codeStatusOf = (
  row: Pick<CodeRow, "usedBy" | "usedAt" | "expiresAt">,
): CodeStatus =>
  row.usedAt
    ? "used"
    : row.expiresAt && new Date(row.expiresAt).getTime() <= Date.now()
      ? "expired"
      : "unused";

export const grantSourceLabels = {
  admin: "后台开通",
  redeem: "兑换码",
  revoke: "后台收回",
  order: "购买",
} as const;

// 16 characters shown as XXXX-XXXX-XXXX-XXXX; the API accepts either form.
export const formatCode = (code: string) => code.replace(/(.{4})(?!$)/g, "$1-");

export const formatPrice = (cents: number) =>
  `¥${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export const isActive = (expiresAt: Date | string) =>
  new Date(expiresAt).getTime() > Date.now();

export const formatDay = (value: Date | string) =>
  new Date(value).toLocaleDateString("zh-CN");

/** Human "剩余 N 天" for an expiry, or "已过期". */
export function remaining(expiresAt: Date | string) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "已过期";
  return `剩余 ${Math.ceil(ms / 86_400_000)} 天`;
}

export const invalidateMembership = { queryKey: ["membership"] } as const;
