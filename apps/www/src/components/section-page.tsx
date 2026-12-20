import { useInfiniteQuery } from "@tanstack/react-query";
import { ContentGrid } from "@/components/content-card";
import { sectionByType, type ContentType } from "@/lib/content";
import { contentsQuery } from "@/lib/query";

export function SectionPage({ type }: { type: ContentType }) {
  const section = sectionByType(type);
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery(contentsQuery(type));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="flex items-center gap-2 font-heading text-2xl font-semibold">
        <section.icon className="size-6" />
        {section.label}
      </h1>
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
