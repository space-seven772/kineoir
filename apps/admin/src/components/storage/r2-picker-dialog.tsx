import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kineoir/ui/components/dialog";
import { R2Browser, type R2BrowserProps } from "./r2-browser";

// Opens the R2 browser in picking mode and closes once a key is chosen.
export function R2PickerDialog({
  open,
  onOpenChange,
  title,
  description,
  onSelect,
  ...browser
}: Omit<R2BrowserProps, "onSelect"> & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  onSelect: (key: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="max-h-[65vh] overflow-y-auto">
          {open && (
            <R2Browser
              {...browser}
              onSelect={(key) => {
                onSelect(key);
                onOpenChange(false);
              }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
