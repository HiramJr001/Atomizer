"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PricePoint } from "@/lib/types";
import { brl } from "@/lib/verdict";

const RANGES = [30, 90, 365] as const;

export function PriceChart({
  historico,
  media90d,
  color,
}: {
  historico: PricePoint[];
  media90d: number;
  color: string;
}) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(90);

  const data = useMemo(
    () =>
      historico
        .filter((h) => h.d <= range)
        .map((h) => ({ dia: -h.d, preco: h.preco }))
        .sort((a, b) => a.dia - b.dia),
    [historico, range]
  );

  return (
    <div className="border border-ash bg-charcoal/60 p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-mono text-[11px] tracking-[0.4em] text-smoke-text">
          // HISTÓRICO DE PREÇO
        </h3>
        <div className="flex gap-1 font-mono text-[11px]">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3 py-1 transition ${
                range === r
                  ? "bg-phosphor/10 text-phosphor"
                  : "text-smoke-text hover:text-bone"
              }`}
            >
              {r}D
            </button>
          ))}
        </div>
      </div>
      {data.length < 3 ? (
        <div className="flex h-64 flex-col items-center justify-center gap-3 border border-dashed border-ash/60">
          <p className="font-mono text-xs tracking-widest text-phosphor">
            ▓ COLETANDO HISTÓRICO — {data.length} snapshot{data.length === 1 ? "" : "s"}
          </p>
          <p className="max-w-sm text-center font-mono text-[11px] leading-relaxed text-smoke-text">
            Este alvo entrou no monitoramento agora. Novos preços são coletados
            a cada ciclo — o gráfico se forma com o tempo. Preço atual:{" "}
            {data.length > 0 ? brl(data[data.length - 1].preco) : "—"}
          </p>
        </div>
      ) : (
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#2a2a2e" strokeDasharray="2 6" vertical={false} />
            <XAxis
              dataKey="dia"
              tickFormatter={(d: number) => (d === 0 ? "hoje" : `${d}d`)}
              tick={{ fill: "#9a968c", fontSize: 10, fontFamily: "monospace" }}
              axisLine={{ stroke: "#2a2a2e" }}
              tickLine={false}
            />
            <YAxis
              domain={["dataMin - 20", "dataMax + 20"]}
              tickFormatter={(v: number) => `R$${Math.round(v)}`}
              tick={{ fill: "#9a968c", fontSize: 10, fontFamily: "monospace" }}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={{
                background: "#0a0a0b",
                border: "1px solid #2a2a2e",
                fontFamily: "monospace",
                fontSize: 12,
              }}
              labelFormatter={(d) => (d === 0 ? "hoje" : `${d} dias`)}
              formatter={(v) => [brl(Number(v)), "menor preço"]}
            />
            <ReferenceLine
              y={media90d}
              stroke="#c9a961"
              strokeDasharray="4 4"
              label={{
                value: `média 90d ${brl(media90d)}`,
                fill: "#c9a961",
                fontSize: 10,
                fontFamily: "monospace",
                position: "insideTopRight",
              }}
            />
            <Area
              type="monotone"
              dataKey="preco"
              stroke={color}
              strokeWidth={1.5}
              fill="url(#priceFill)"
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      )}
    </div>
  );
}
