"use client";

import { formatCurrency, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

export function ChartTooltip({
  active,
  payload,
  label,
  currency = "USD",
  formatter,
  className,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  currency?: string;
  formatter?: (value: number, name: string) => string;
  className?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-popover/95 px-3 py-2 text-xs shadow-soft backdrop-blur-xl",
        className
      )}
    >
      {label !== undefined && (
        <p className="mb-1.5 font-medium text-foreground">{String(label)}</p>
      )}
      <div className="space-y-1">
        {payload.map((entry, index) => (
          <div key={index} className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            <span className="text-muted-foreground">{String(entry.name)}</span>
            <span className="ml-auto font-medium text-foreground">
              {formatter
                ? formatter(Number(entry.value), String(entry.name))
                : currency
                  ? formatCurrency(Number(entry.value), currency, { compact: true })
                  : formatNumber(Number(entry.value))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
