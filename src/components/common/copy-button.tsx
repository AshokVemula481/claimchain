"use client";

import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCopyToClipboard } from "@/hooks/useUtilities";
import { Button } from "@/components/ui/button";

export function CopyButton({
  value,
  label,
  className,
  size = "icon-sm",
}: {
  value: string;
  label?: string;
  className?: string;
  size?: "icon" | "icon-sm";
}) {
  const { copied, copy } = useCopyToClipboard();
  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      onClick={() => copy(value)}
      aria-label={label ?? "Copy to clipboard"}
      className={cn("text-muted-foreground hover:text-foreground", className)}
    >
      {copied ? <Check className="text-success" /> : <Copy />}
    </Button>
  );
}
