import { BackgroundBeams } from "@kineoir/ui/components/background-beams";
import { Skeleton } from "@kineoir/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Shelf } from "@/components/content-card";
import { Hero } from "@/components/hero";
import { sections, type Section } from "@/lib/content";
import { latestQuery } from "@/lib/query";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const { data, isLoading } = useQuery(latestQuery(undefined, 5));

  return (
    <div className="flex flex-col gap-10 md:gap-12">
      {isLoading ? (
        <Skeleton className="-mx-4 -mt-4 h-[480px] md:mx-0 md:mt-0 md:aspect-[12/5] md:h-auto md:min-h-[420px] md:rounded-3xl" />
      ) : data?.items.length ? (
        <Hero items={data.items} />
      ) : (
        <section className="dark relative flex flex-col gap-3 overflow-hidden rounded-3xl bg-background px-6 py-16 text-foreground md:px-12 md:py-24">
          <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-5xl">
            视频、漫画、小说、短剧
          </h1>
          <p className="text-muted-foreground md:text-lg">
            一个地方，追完所有喜欢的故事。
          </p>
          <BackgroundBeams />
        </section>
      )}

      {sections.map((section) => (
        <HomeShelf key={section.type} section={section} />
      ))}
    </div>
  );
}

function HomeShelf({ section }: { section: Section }) {
  const { data, isLoading } = useQuery(latestQuery(section.type, 12));
  return (
    <Shelf
      title={section.label}
      to={`/${section.path}`}
      type={section.type}
      items={data?.items}
      isLoading={isLoading}
    />
  );
}
