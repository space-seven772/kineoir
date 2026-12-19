import { createFileRoute } from "@tanstack/react-router";
import { ContentDetail } from "@/components/content/content-detail";
import { contentDetailQuery } from "@/lib/content";

export const Route = createFileRoute("/_app/videos/$id")({
  loader: ({ context, params }) =>
    context.queryClient.prefetchQuery(contentDetailQuery(params.id)),
  staticData: { title: "视频详情" },
  component: RouteComponent,
});

function RouteComponent() {
  const { id } = Route.useParams();
  return <ContentDetail type="video" id={id} />;
}
