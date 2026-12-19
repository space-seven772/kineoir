import { createFileRoute } from "@tanstack/react-router";
import { ContentList } from "@/components/content/content-list";
import { contentListQuery, parseContentListSearch } from "@/lib/content";

export const Route = createFileRoute("/_app/dramas/")({
  validateSearch: parseContentListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    context.queryClient.prefetchQuery(contentListQuery("drama", deps)),
  staticData: { title: "短剧管理" },
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ContentList
      type="drama"
      search={search}
      onSearchChange={(next) => navigate({ search: next })}
    />
  );
}
