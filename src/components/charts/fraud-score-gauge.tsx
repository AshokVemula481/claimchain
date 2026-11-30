"use client";

import { RadialBar, RadialBarChart, PolarAngleAxis, ResponsiveContainer } from "recharts";
import { fraudRiskLevel } from "@/lib/constants";
import { useUIStore } from "@/store/ui";

export function FraudScoreGauge({ score, size = 180 }: { score: number; size?: number }) {
  const { fraudHighThreshold, fraudMediumThreshold } = useUIStore((state) => state.settings);
  const risk = fraudRiskLevel(score, { high: fraudHighThreshold, medium: fraudMediumThreshold });
  const color =
    risk.tone === "danger"
      ? "var(--destructive)"
      : risk.tone === "warning"
        ? "var(--warning)"
        : "var(--success)";
  const clamped = Math.min(100, Math.max(0, score));
  const data = [{ name: "risk", value: clamped, fill: color }];

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          innerRadius="72%"
          outerRadius="100%"
          data={data}
          startAngle={220}
          endAngle={-40}
          barSize={12}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
          <RadialBar background={{ fill: "var(--secondary)" }} dataKey="value" cornerRadius={10} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-4xl font-semibold tracking-tight" style={{ color }}>
          {clamped}
        </span>
        <span className="text-xs text-muted-foreground">/ 100</span>
        <span className="mt-1 text-xs font-medium" style={{ color }}>
          {risk.label}
        </span>
      </div>
    </div>
  );
}
