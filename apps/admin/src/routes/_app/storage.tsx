import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kineoir/ui/components/card";
import { createFileRoute } from "@tanstack/react-router";
import { R2Browser } from "@/components/storage/r2-browser";

export const Route = createFileRoute("/_app/storage")({
  staticData: { title: "资源存储" },
  component: Storage,
});

function Storage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>资源存储</CardTitle>
        <CardDescription>
          R2 存储桶中的视频、漫画图片和小说文本，内容管理中的封面与剧集/章节从这里选择
        </CardDescription>
      </CardHeader>
      <CardContent>
        <R2Browser />
      </CardContent>
    </Card>
  );
}
