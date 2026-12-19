import { QueryClient, queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
    },
  },
});

// Eden resolves to `{ data, error }` instead of throwing; TanStack Query needs a throw to enter the error state.
export async function unwrap<TData>(
  request: Promise<
    | { data: TData; error: null }
    | { data: null; error: { status: unknown; value: unknown } }
  >,
): Promise<TData> {
  const res = await request;
  if (res.error) throw res.error;
  return res.data;
}

export const healthQuery = queryOptions({
  queryKey: ["health"],
  queryFn: () => unwrap(api.health.get()),
});

// Resolves to `null` when signed out so route guards can redirect instead of erroring.
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const res = await api.me.get();
    if (res.error) {
      if (res.error.status === 401) return null;
      throw res.error;
    }
    return res.data;
  },
});

export function safeRedirect(value: unknown) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : undefined;
}
