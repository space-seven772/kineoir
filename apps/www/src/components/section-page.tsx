import { Button } from "@kineoir/ui/components/button";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ContentGrid } from "@/components/content-card";
import { sectionByType, sections, type ContentType } from "@/lib/content";
import { contentsQuery, tagsQuery } from "@/lib/query";

export function SectionPage({
  type,
  tag,
}: {
  type: ContentType;
  tag?: string;
}) {
  const section = sectionByType(type);
  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery(contentsQuery({ type, tag }));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <nav
          aria-label="分类切换"
          className="-mx-4 mb-2 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:hidden"
        >
          {sections.map((item) => {
            const selected = item.type === type;
            return (
              <Button
                key={item.type}
                variant={selected ? "default" : "secondary"}
                className="shrink-0 rounded-full"
                aria-current={selected ? "page" : undefined}
                render={<Link to={`/${item.path}`} replace />}
                nativeButton={false}
              >
                <item.icon data-icon="inline-start" />
                {item.label}
              </Button>
            );
          })}
        </nav>
        <h1 className="hidden font-heading text-3xl font-semibold tracking-tight md:block md:text-4xl">
          {section.label}
        </h1>
        <p className="text-sm text-muted-foreground">
          {data ? `共 ${data.pages[0]?.total ?? 0} 部作品` : "\u00a0"}
        </p>
      </header>
      <TagFilter type={type} active={tag} />
      <ContentGrid
        type={type}
        items={data?.pages.flatMap((page) => page.items)}
        isLoading={isLoading}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        onLoadMore={() => fetchNextPage()}
        emptyText={
          tag ? `暂无“${tag}”相关${section.label}` : `暂无${section.label}`
        }
      />
    </div>
  );
}

function TagFilter({ type, active }: { type: ContentType; active?: string }) {
  const { path } = sectionByType(type);
  const { data: tags, isLoading } = useQuery(tagsQuery(type));

  if (isLoading)
    return (
      <div className="flex gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-7 w-14 rounded-full" />
        ))}
      </div>
    );
  if (!tags?.length) return null;

  const options = [
    { key: "all", label: "全部", tag: undefined },
    ...tags.map((item) => ({ key: item.id, label: item.name, tag: item.name })),
  ];

  return (
    <nav
      aria-label="标签筛选"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
    >
      {options.map((option) => {
        const selected = option.tag === active;
        return (
          <Button
            key={option.key}
            size="sm"
            variant={selected ? "default" : "outline"}
            className="shrink-0 rounded-full"
            aria-current={selected ? "page" : undefined}
            render={
              <Link
                to={`/${path}`}
                search={{ tag: option.tag }}
                replace
                resetScroll={false}
              />
            }
            nativeButton={false}
          >
            {option.label}
          </Button>
        );
      })}
    </nav>
  );
}
