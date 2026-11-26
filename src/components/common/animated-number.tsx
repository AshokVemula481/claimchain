"use client";

import { useEffect, useRef, useState } from "react";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";

interface AnimatedNumberProps {
  value: number;
  format?: "currency" | "number" | "percent" | "days" | "compact";
  currency?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}

function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function AnimatedNumber({
  value,
  format = "number",
  currency = "USD",
  decimals,
  duration = 900,
  className,
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = fromRef.current;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const next = from + (value - from) * easeOut(progress);
      setDisplay(next);
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, duration]);

  let formatted: string;
  switch (format) {
    case "currency":
      formatted = formatCurrency(display, currency, { decimals });
      break;
    case "percent":
      formatted = formatPercent(display, decimals ?? 0);
      break;
    case "days":
      formatted = `${Math.round(display)}d`;
      break;
    case "compact":
      formatted = formatNumber(display, { compact: true });
      break;
    default:
      formatted = formatNumber(display);
  }

  return (
    <span className={className} aria-label={formatted}>
      {formatted}
    </span>
  );
}
