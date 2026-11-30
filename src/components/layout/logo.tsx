import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { APP_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function Logo({
  href = "/",
  showWordmark = true,
  className,
}: {
  href?: string;
  showWordmark?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("group flex items-center gap-2.5", className)}
      aria-label={APP_CONFIG.name}
    >
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl gradient-primary text-white shadow-[0_10px_30px_-12px] shadow-primary/70 transition-transform duration-300 group-hover:scale-105">
        <ShieldCheck className="h-5 w-5" />
      </span>
      {showWordmark && (
        <span className="font-display text-lg font-semibold tracking-tight text-foreground">
          {APP_CONFIG.name}
        </span>
      )}
    </Link>
  );
}
