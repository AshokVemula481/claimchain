import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/common/animated-number";

interface StatCardProps {
  label: string;
  value: number;
  format?: "currency" | "number" | "percent" | "days" | "compact";
  currency?: string;
  icon: React.ComponentType<{ className?: string }>;
  delta?: number;
  trend?: "up" | "down" | "flat";
  hint?: string;
  accent?: "primary" | "success" | "warning" | "danger" | "info";
  className?: string;
  index?: number;
}

const ACCENTS = {
  primary: { text: "text-primary", bg: "bg-primary/10", ring: "ring-primary/20" },
  success: { text: "text-success", bg: "bg-success/10", ring: "ring-success/20" },
  warning: { text: "text-warning", bg: "bg-warning/10", ring: "ring-warning/20" },
  danger: { text: "text-destructive", bg: "bg-destructive/10", ring: "ring-destructive/20" },
  info: { text: "text-info", bg: "bg-info/10", ring: "ring-info/20" },
};

export function StatCard({
  label,
  value,
  format = "number",
  currency,
  icon: Icon,
  delta,
  trend = "flat",
  hint,
  accent = "primary",
  className,
}: StatCardProps) {
  const tones = ACCENTS[accent];
  const TrendIcon = trend === "up" ? ArrowUpRight : trend === "down" ? ArrowDownRight : Minus;
  const trendColor =
    trend === "up"
      ? "text-success"
      : trend === "down"
        ? "text-destructive"
        : "text-muted-foreground";

  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-0 blur-2xl transition-opacity duration-500 group-hover:opacity-40",
          tones.bg,
        )}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-xl ring-1",
            tones.bg,
            tones.ring,
            tones.text,
          )}
        >
          <Icon className="h-4.5 w-4.5" />
        </span>
      </div>
      <div className="mt-3 flex items-end gap-2">
        <p className="font-display text-2xl font-semibold tracking-tight text-foreground">
          <AnimatedNumber value={value} format={format} currency={currency} />
        </p>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        {delta !== undefined && (
          <span className={cn("inline-flex items-center gap-0.5 font-medium", trendColor)}>
            <TrendIcon className="h-3.5 w-3.5" />
            {Math.abs(delta)}%
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </div>
    </div>
  );
}
