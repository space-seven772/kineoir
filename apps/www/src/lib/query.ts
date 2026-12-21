import {
  QueryClient,
  infiniteQueryOptions,
  queryOptions,
} from "@tanstack/react-query";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import type { ContentType } from "@/lib/content";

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

// Resolves to `null` without a session, so the root route can start an anonymous one.
export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw error;
    return data?.user ?? null;
  },
});

export const clientConfigQuery = queryOptions({
  queryKey: ["config"],
  queryFn: () => unwrap(api.config.get()),
  staleTime: Infinity,
});

type ContentFilter = { type?: ContentType; q?: string; tag?: string };

const fetchContents = (filter: ContentFilter, page: number, pageSize: number) =>
  unwrap(api.contents.get({ query: { ...filter, page, pageSize } }));

export type ContentList = Awaited<ReturnType<typeof fetchContents>>;

// `type` omitted = newest across every section (home hero).
export const latestQuery = (type: ContentType | undefined, limit: number) =>
  queryOptions({
    queryKey: ["contents", type ?? "all", "latest", limit],
    queryFn: () => fetchContents({ type }, 1, limit),
  });

export const contentsQuery = (filter: ContentFilter) =>
  infiniteQueryOptions({
    queryKey: ["contents", filter],
    queryFn: ({ pageParam }) => fetchContents(filter, pageParam, 24),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
  });

// Tags with published content in a section, for the list filter bar.
export const tagsQuery = (type: ContentType) =>
  queryOptions({
    queryKey: ["tags", type],
    queryFn: () => unwrap(api.tags.get({ query: { type } })),
    staleTime: 5 * 60_000,
  });

const fetchContent = (id: string) => unwrap(api.contents({ id }).get());
const fetchItem = (id: string, itemId: string) =>
  unwrap(api.contents({ id }).items({ itemId }).get());

export type ContentDetail = Awaited<ReturnType<typeof fetchContent>>;
export type ContentItem = Awaited<ReturnType<typeof fetchItem>>;

export const contentQuery = (id: string) =>
  queryOptions({
    queryKey: ["content", id],
    queryFn: () => fetchContent(id),
  });

export const itemQuery = (id: string, itemId: string) =>
  queryOptions({
    queryKey: ["content", id, "item", itemId],
    queryFn: () => fetchItem(id, itemId),
  });

export const interactionsQuery = (id: string) =>
  queryOptions({
    queryKey: ["content", id, "interactions"],
    queryFn: () => unwrap(api.contents({ id }).interactions.get()),
  });

// `itemId` omitted = comments across every episode/chapter.
const fetchComments = (id: string, itemId?: string, cursor?: string) =>
  unwrap(
    api.contents({ id }).comments.get({ query: { itemId, cursor, limit: 20 } }),
  );

export type CommentThread = Awaited<
  ReturnType<typeof fetchComments>
>["items"][number];
export type CommentReply = CommentThread["replies"][number];

export const commentsQuery = (id: string, itemId?: string) =>
  infiniteQueryOptions({
    queryKey: ["content", id, "comments", itemId ?? "all"],
    queryFn: ({ pageParam }) => fetchComments(id, itemId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export const repliesQuery = (commentId: string) =>
  infiniteQueryOptions({
    queryKey: ["comment", commentId, "replies"],
    queryFn: ({ pageParam }) =>
      unwrap(
        api
          .comments({ id: commentId })
          .replies.get({ query: { cursor: pageParam, limit: 20 } }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

// Prefix of every favorites list; invalidate this after (un)favoriting.
export const favoritesKey = ["me", "favorites"] as const;

// `type` omitted = favorites across every section.
export const favoritesQuery = (type?: ContentType) =>
  infiniteQueryOptions({
    queryKey: [...favoritesKey, type ?? "all"],
    queryFn: ({ pageParam }) =>
      unwrap(api.me.favorites.get({ query: { type, cursor: pageParam } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export function safeRedirect(value: unknown) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : undefined;
}

// API errors carry `{ message }` JSON (see apps/api `errors`); fall back for anything else.
export function errorMessage(error: unknown, fallback = "操作失败，请重试") {
  const value =
    error && typeof error === "object" && "value" in error
      ? error.value
      : undefined;
  return value &&
    typeof value === "object" &&
    "message" in value &&
    typeof value.message === "string"
    ? value.message
    : fallback;
}
