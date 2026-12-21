import { Badge } from "@kineoir/ui/components/badge";
import { CrownIcon } from "lucide-react";

export function LevelBadge({
  level,
  muted,
}: {
  level: { name: string; color?: string | null };
  /** Expired or disabled. */
  muted?: boolean;
}) {
  return (
    <Badge variant="outline" className={muted ? "opacity-50" : undefined}>
      <CrownIcon
        data-icon="inline-start"
        style={level.color ? { color: level.color } : undefined}
      />
      {level.name}
    </Badge>
  );
}
