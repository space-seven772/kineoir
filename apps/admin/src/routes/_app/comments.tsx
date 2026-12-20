import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import { createFileRoute } from "@tanstack/react-router";
import { CommentTable } from "@/components/comments/comment-table";
import { commentListQuery, parseCommentListSearch } from "@/lib/comments";

export const Route = createFileRoute("/_app/comments")({
  validateSearch: parseCommentListSearch,
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    context.queryClient.prefetchQuery(commentListQuery(deps)),
  staticData: { title: "评论管理" },
  component: RouteComponent,
});

function RouteComponent() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <Card>
      <CardHeader>
        <CardTitle>评论管理</CardTitle>
        <CardDescription>
          审核视频、漫画、小说与短剧下的用户评论；隐藏可恢复，删除会连同回复一起移除
        </CardDescription>
      </CardHeader>
      <CardContent>
        <CommentTable
          search={search}
          onSearchChange={(next) => navigate({ search: next })}
        />
      </CardContent>
    </Card>
  );
}
