import { useInfiniteQuery } from "@tanstack/react-query";
import { ContentGrid } from "@/components/content-card";
import { sectionByType, type ContentType } from "@/lib/content";
import { contentsQuery } from "@/lib/query";

export function SectionPage({ type }: { type: ContentType }) {
  const section = sectionByType(type);
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery(contentsQuery({ type }));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          {section.label}
        </h1>
        <p className="text-sm text-muted-foreground">
          {data ? `共 ${data.pages[0]?.total ?? 0} 部作品` : "\u00a0"}
        </p>
      </header>
      <ContentGrid
        type={type}
        items={data?.pages.flatMap((page) => page.items)}
        isLoading={isLoading}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        onLoadMore={() => fetchNextPage()}
        emptyText={`暂无${section.label}`}
      />
    </div>
  );
}
