import { Button } from "@kineoir/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kineoir/ui/components/tooltip";

// Icon-only ghost button with a tooltip label, for table row actions.
export function IconAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
