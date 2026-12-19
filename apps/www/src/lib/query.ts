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
