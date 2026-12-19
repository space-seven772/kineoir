import { createFileRoute } from "@tanstack/react-router";
import { ContentDetail } from "@/components/content/content-detail";
import { contentDetailQuery } from "@/lib/content";

export const Route = createFileRoute("/_app/novels/$id")({
  loader: ({ context, params }) =>
    context.queryClient.prefetchQuery(contentDetailQuery(params.id)),
  staticData: { title: "小说详情" },
  component: RouteComponent,
});

function RouteComponent() {
  const { id } = Route.useParams();
  return <ContentDetail type="novel" id={id} />;
}
