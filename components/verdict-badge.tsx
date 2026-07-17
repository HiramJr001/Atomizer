import type { Verdict } from "@/lib/types";
import { VERDICT_META } from "@/lib/verdict";

export function VerdictBadge({
  verdict,
  size = "md",
}: {
  verdict: Verdict;
  size?: "sm" | "md" | "lg";
}) {
  const meta = VERDICT_META[verdict];
  const pad =
    size === "lg" ? "px-6 py-3 text-sm" : size === "sm" ? "px-3 py-1 text-[10px]" : "px-4 py-2 text-xs";
  return (
    <span
      className={`inline-flex items-center gap-3 border font-mono tracking-[0.3em] ${pad}`}
      style={{
        color: meta.color,
        borderColor: `${meta.color}55`,
        background: `${meta.color}0d`,
      }}
    >
      <span
        className="inline-block h-2 w-2 rounded-full led-pulse"
        style={
          { backgroundColor: meta.color, "--led-color": meta.led } as React.CSSProperties
        }
      />
      {meta.label}
    </span>
  );
}
