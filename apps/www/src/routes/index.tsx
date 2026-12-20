import { BackgroundBeams } from "@kineoir/ui/components/background-beams";
import { BlurFade } from "@kineoir/ui/components/blur-fade";
import { Button } from "@kineoir/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { ContentGrid } from "@/components/content-card";
import { sections, type Section } from "@/lib/content";
import { latestQuery } from "@/lib/query";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <div className="flex flex-col gap-10">
      <section className="relative flex flex-col items-start gap-3 overflow-hidden rounded-3xl border bg-muted/30 px-6 py-12 md:px-12 md:py-20">
        <BlurFade>
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            视频、漫画、小说、短剧
          </h1>
        </BlurFade>
        <BlurFade delay={0.1}>
          <p className="text-muted-foreground md:text-lg">
            一个地方，追完所有喜欢的故事。
          </p>
        </BlurFade>
        <BlurFade delay={0.2} className="flex flex-wrap gap-2 pt-2">
          {sections.map((section) => (
            <Button
              key={section.type}
              variant="outline"
              render={<Link to={`/${section.path}`} />}
              nativeButton={false}
            >
              <section.icon data-icon="inline-start" />
              {section.label}
            </Button>
          ))}
        </BlurFade>
        <BackgroundBeams />
      </section>

      {sections.map((section) => (
        <HomeSection key={section.type} section={section} />
      ))}
    </div>
  );
}

function HomeSection({ section }: { section: Section }) {
  // Videos are wider, so fewer fit a row.
  const { data, isLoading } = useQuery(
    latestQuery(section.type, section.type === "video" ? 4 : 6),
  );
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-xl font-semibold">{section.label}</h2>
        <Button
          variant="ghost"
          size="sm"
          render={<Link to={`/${section.path}`} />}
          nativeButton={false}
        >
          更多
          <ChevronRightIcon data-icon="inline-end" />
        </Button>
      </div>
      <ContentGrid
        type={section.type}
        items={data?.items}
        isLoading={isLoading}
        emptyText={`暂无${section.label}`}
      />
    </section>
  );
}
