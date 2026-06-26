import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sparkles } from "lucide-react";

const TOOLTIP_STORAGE_KEY = "seenAiRecommendationTooltip";

type AiRecommendationTooltipProps = {
  children: ReactNode;
};

export function AiRecommendationTooltip({ children }: AiRecommendationTooltipProps) {
  const [open, setOpen] = useState(false);
  const [dismissedThisSession, setDismissedThisSession] = useState(false);

  useEffect(() => {
    setOpen(localStorage.getItem(TOOLTIP_STORAGE_KEY) !== "true");
  }, []);

  const closeTooltip = (persist: boolean) => {
    if (persist) {
      localStorage.setItem(TOOLTIP_STORAGE_KEY, "true");
    }
    setDismissedThisSession(true);
    setOpen(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (localStorage.getItem(TOOLTIP_STORAGE_KEY) === "true" || dismissedThisSession) {
      setOpen(false);
      return;
    }

    setOpen(nextOpen);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Smart Alumni Recommendation</h3>
          </div>
          <p className="text-sm leading-5 text-muted-foreground">
            Discover the most relevant alumni and peers using AI-assisted recommendations based on skills,
            activity, and career domain.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button size="sm" variant="ghost" onClick={() => closeTooltip(true)}>
              Don't show again
            </Button>
            <Button size="sm" onClick={() => closeTooltip(false)}>
              Got it
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
