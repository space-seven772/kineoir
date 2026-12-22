import { Badge } from "@kineoir/ui/components/badge";
import { Button } from "@kineoir/ui/components/button";
import { cn } from "@kineoir/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon, PlayIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { ContentSummary } from "@/components/content-card";
import { countLabel, mediaUrl, sectionByType, startLabel } from "@/lib/content";

export type HeroItem = ContentSummary & {
  description: string | null;
  tags: string[];
};

const INTERVAL = 6000;

// Featured carousel. Always rendered dark (`.dark` scopes the theme tokens) so text stays legible over artwork.
export function Hero({ items }: { items: HeroItem[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const item = items[index % items.length];
  const section = sectionByType(item.type);
  const go = (step: number) =>
    setIndex((current) => (current + step + items.length) % items.length);

  // Restarts after manual navigation so a click never gets skipped right away.
  useEffect(() => {
    if (paused || items.length < 2) return undefined;
    const timer = setTimeout(
      () => setIndex((current) => (current + 1) % items.length),
      INTERVAL,
    );
    return () => clearTimeout(timer);
  }, [index, paused, items.length]);

  return (
    <section
      className="dark relative isolate mx-[calc(50%-50cqw)] -mt-4 h-[480px] overflow-hidden bg-background text-foreground md:-mt-6 md:h-[clamp(420px,40vw,680px)]"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={item.id}
          className="absolute inset-0 -z-10"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        >
          {item.coverKey &&
            (item.type === "video" ? (
              <img
                src={mediaUrl(item.coverKey)}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <>
                <img
                  src={mediaUrl(item.coverKey)}
                  alt=""
                  className="size-full scale-110 object-cover opacity-50 blur-2xl"
                />
                <img
                  src={mediaUrl(item.coverKey)}
                  alt=""
                  className="absolute top-1/2 right-[8%] hidden aspect-[3/4] h-[76%] -translate-y-1/2 rounded-2xl object-cover shadow-2xl ring-1 ring-foreground/10 md:block"
                />
              </>
            ))}
          <div className="absolute inset-0 bg-linear-to-t from-background via-background/40 to-transparent md:bg-linear-to-r md:via-background/60" />
        </motion.div>
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-1/4 bg-linear-to-t from-(--page-bg) from-5% via-(--page-bg)/50 to-transparent md:h-2/5" />

      <div className="mx-auto flex h-full max-w-[100rem] flex-col justify-end gap-4 p-6 pb-24 md:justify-center md:px-8 md:pt-12 md:pb-28 md:*:max-w-xl lg:px-12">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={item.id}
            className="flex flex-col items-start gap-3"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.35 }}
          >
            <Badge variant="secondary">
              <section.icon data-icon="inline-start" />
              {section.label}
            </Badge>
            <h2 className="line-clamp-2 font-heading text-3xl font-semibold tracking-tight md:text-5xl">
              {item.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              {[item.author, countLabel(item), ...item.tags.slice(0, 3)]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {item.description && (
              <p className="line-clamp-2 text-sm text-foreground/80 md:text-base">
                {item.description}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
        <div className="flex gap-2">
          <Button
            size="lg"
            render={<Link to="/content/$id" params={{ id: item.id }} />}
            nativeButton={false}
          >
            <PlayIcon data-icon="inline-start" className="fill-current" />
            {startLabel(item.type)}
          </Button>
          <Button
            size="lg"
            variant="secondary"
            render={<Link to={`/${section.path}`} />}
            nativeButton={false}
          >
            更多{section.label}
          </Button>
        </div>
      </div>

      {items.length > 1 && (
        <>
          <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-1.5">
            {items.map((entry, position) => (
              <button
                key={entry.id}
                type="button"
                aria-label={`第 ${position + 1} 个`}
                aria-current={position === index}
                onClick={() => setIndex(position)}
                className={cn(
                  "h-1.5 w-1.5 rounded-full bg-(--page-fg)/30 transition-all duration-300 hover:bg-(--page-fg)/60",
                  position === index && "w-6 bg-(--page-fg)",
                )}
              />
            ))}
          </div>
          <div className="absolute right-5 bottom-4 hidden gap-1 text-(--page-fg) md:flex">
            <Button
              variant="ghost"
              size="icon"
              aria-label="上一个"
              onClick={() => go(-1)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="下一个"
              onClick={() => go(1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
