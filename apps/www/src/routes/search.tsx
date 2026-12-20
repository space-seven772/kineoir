import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@kineoir/ui/components/empty";
import { useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import { ContentGrid } from "@/components/content-card";
import { SearchForm } from "@/components/search-form";
import { contentsQuery } from "@/lib/query";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => ({
    q: typeof search.q === "string" && search.q ? search.q : undefined,
  }),
  component: SearchPage,
});

function SearchPage() {
  const { q } = Route.useSearch();
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery({ ...contentsQuery({ q }), enabled: !!q });

  return (
    <div className="flex flex-col gap-6">
      <SearchForm defaultValue={q} autoFocus={!q} className="md:hidden" />
      {q ? (
        <>
          <header className="flex flex-col gap-1">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              “{q}”
            </h1>
            <p className="text-sm text-muted-foreground">
              {data ? `找到 ${data.pages[0]?.total ?? 0} 部作品` : "\u00a0"}
            </p>
          </header>
          <ContentGrid
            items={data?.pages.flatMap((page) => page.items)}
            isLoading={isLoading}
            hasNextPage={hasNextPage}
            isFetchingNextPage={isFetchingNextPage}
            onLoadMore={() => fetchNextPage()}
            emptyText="没有找到相关作品"
          />
        </>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchIcon />
            </EmptyMedia>
            <EmptyTitle>搜索作品</EmptyTitle>
            <EmptyDescription>
              输入标题关键词，查找视频、漫画、小说和短剧
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}
