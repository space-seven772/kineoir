import { Button } from "@kineoir/ui/components/button";
import { cn } from "@kineoir/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import { CrownIcon, LockIcon } from "lucide-react";
import type { LevelSummary } from "@/lib/membership";
import { meQuery } from "@/lib/query";

const DEFAULT_COLOR = "#f59e0b";

/** Small crown tag for members-only content, tinted with the level's color. */
export function VipBadge({
  level,
  className,
}: {
  level: Pick<LevelSummary, "name" | "color">;
  className?: string;
}) {
  const color = level.color || DEFAULT_COLOR;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] leading-none font-semibold text-white shadow-sm",
        className,
      )}
      style={{ backgroundColor: color }}
    >
      <CrownIcon className="size-3" />
      {level.name}
    </span>
  );
}

/** Shown instead of a locked episode/chapter: what's needed and how to get it. */
export function Paywall({
  level,
  unit,
  overlay,
  hasPreview,
  className,
}: {
  level: Pick<LevelSummary, "name" | "color"> | null;
  unit: string;
  /** Inside a dark player frame instead of a standalone card. */
  overlay?: boolean;
  /** A trial clip was available (and has finished). */
  hasPreview?: boolean;
  className?: string;
}) {
  const { data: user } = useQuery(meQuery);
  const href = useRouterState({ select: (s) => s.location.href });
  const guest = !user || user.isAnonymous;
  const name = level?.name ?? "会员";
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-6 py-10 text-center",
        overlay
          ? "bg-black/70 text-white backdrop-blur-sm"
          : "rounded-2xl border bg-linear-to-b from-amber-500/10 to-transparent",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
        <LockIcon className="size-6" />
      </span>
      <div className="flex flex-col gap-1.5">
        <p className="font-heading text-lg font-semibold">
          {hasPreview ? "试看结束" : `本${unit}为「${name}」专享`}
        </p>
        <p
          className={cn(
            "text-sm",
            overlay ? "text-white/70" : "text-muted-foreground",
          )}
        >
          {guest
            ? `登录并开通${name}后即可观看完整内容`
            : `开通${name}，解锁本${unit}及全部会员内容`}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {guest && (
          <Button
            variant="outline"
            className={cn(
              overlay &&
                "border-white/30 bg-transparent text-white hover:bg-white/15 hover:text-white",
            )}
            render={<Link to="/login" search={{ redirect: href }} />}
            nativeButton={false}
          >
            登录
          </Button>
        )}
        <Button
          className="bg-amber-500 text-white hover:bg-amber-500/90"
          render={<Link to="/vip" />}
          nativeButton={false}
        >
          <CrownIcon data-icon="inline-start" />
          开通{name}
        </Button>
      </div>
    </div>
  );
}
