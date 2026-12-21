import { Button } from "@kineoir/ui/components/button";
import { cn } from "@kineoir/ui/lib/utils";
import { HeadsetIcon, XIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { clientConfigQuery } from "@/lib/query";

export function SupportChat() {
  const { data } = useQuery(clientConfigQuery);
  const url = data?.supportChatUrl;
  const [open, setOpen] = useState(false);
  // Keep the iframe mounted after first open so closing doesn't reset the chat.
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!url) return null;

  const label = open ? "关闭客服" : "联系客服";

  return (
    <>
      {loaded && (
        <div
          id="support-chat-panel"
          className={cn(
            // Mobile: full screen. Desktop: floating above the button.
            "fixed inset-0 z-50 flex origin-bottom-right flex-col overflow-hidden bg-background pt-[env(safe-area-inset-top)] transition-[opacity,scale] duration-150 md:inset-auto md:right-8 md:bottom-26 md:h-[min(40rem,calc(100svh-10rem))] md:w-96 md:rounded-3xl md:border md:pt-0 md:shadow-2xl",
            open ? "scale-100 opacity-100" : "pointer-events-none scale-95 opacity-0",
          )}
          inert={!open}
        >
          <div className="flex h-12 shrink-0 items-center justify-between border-b pr-2 pl-4 md:hidden">
            <span className="font-heading font-medium">联系客服</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="关闭客服"
              onClick={() => setOpen(false)}
            >
              <XIcon weight="bold" />
            </Button>
          </div>
          <iframe src={url} title="联系客服" className="min-h-0 w-full flex-1" />
        </div>
      )}
      <Button
        size="icon-lg"
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls="support-chat-panel"
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 size-12 rounded-full shadow-lg md:right-8 md:bottom-8"
        onClick={() => {
          setLoaded(true);
          setOpen((v) => !v);
        }}
      >
        {open ? (
          <XIcon weight="bold" className="size-6" />
        ) : (
          <HeadsetIcon weight="fill" className="size-6" />
        )}
      </Button>
    </>
  );
}
