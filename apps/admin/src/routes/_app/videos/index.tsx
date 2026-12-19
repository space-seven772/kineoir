import { createFileRoute } from "@tanstack/react-router";
import { ContentList } from "@/components/content/content-list";
import { contentListQuery, parseContentListSearch } from "@/lib/content";

export const Route = createFileRoute("/_app/videos/")({
  validateSearch: parseContentListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    context.queryClient.prefetchQuery(contentListQuery("video", deps)),
  staticData: { title: "视频管理" },
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ContentList
      type="video"
      search={search}
      onSearchChange={(next) => navigate({ search: next })}
    />
  );
}
