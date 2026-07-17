"use client";

import Link from "next/link";
import { Trash2, TrendingDown, TrendingUp, Vault } from "lucide-react";
import { useVault } from "@/lib/vault";
import { PERFUMES } from "@/lib/data";
import { computeVerdict, brl, VERDICT_META } from "@/lib/verdict";
import { SearchTerminal } from "@/components/search-terminal";

export default function VaultPage() {
  const { items, ready, remove } = useVault();

  const enriched = items
    .map((item) => {
      const perfume = PERFUMES.find(
        (p) => p.id === item.perfumeId || p.slug === item.perfumeId
      );
      if (!perfume) return null;
      const v = computeVerdict(perfume);
      const delta = ((v.precoMinimo - item.valorPago) / item.valorPago) * 100;
      return { item, perfume, v, delta };
    })
    .filter(Boolean) as {
    item: (typeof items)[number];
    perfume: (typeof PERFUMES)[number];
    v: ReturnType<typeof computeVerdict>;
    delta: number;
  }[];

  const totalPago = enriched.reduce((s, e) => s + e.item.valorPago, 0);
  const totalMercado = enriched.reduce((s, e) => s + e.v.precoMinimo, 0);
  const deltaTotal = totalPago > 0 ? ((totalMercado - totalPago) / totalPago) * 100 : 0;

  return (
    <div className="mx-auto min-h-[calc(100vh-3rem)] max-w-6xl px-6 py-16 noise">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-[11px] tracking-[0.5em] text-gold">
            /// ACERVO PESSOAL — ACESSO RESTRITO ///
          </p>
          <h1 className="mt-2 font-display text-5xl font-black text-bone">
            My Vault
          </h1>
        </div>
        {enriched.length > 0 && (
          <div className="flex gap-px border border-ash bg-ash font-mono">
            <div className="bg-void px-5 py-3">
              <p className="text-[10px] tracking-widest text-smoke-text">INVESTIDO</p>
              <p className="text-lg text-bone">{brl(totalPago)}</p>
            </div>
            <div className="bg-void px-5 py-3">
              <p className="text-[10px] tracking-widest text-smoke-text">MERCADO HOJE</p>
              <p className="text-lg text-bone">{brl(totalMercado)}</p>
            </div>
            <div className="bg-void px-5 py-3">
              <p className="text-[10px] tracking-widest text-smoke-text">DELTA</p>
              <p
                className="flex items-center gap-1 text-lg"
                style={{ color: deltaTotal >= 0 ? "#00ff9c" : "#ff3b3b" }}
              >
                {deltaTotal >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {deltaTotal >= 0 ? "+" : ""}
                {deltaTotal.toFixed(1)}%
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="mt-10">
        <p className="mb-3 font-mono text-[11px] tracking-[0.4em] text-smoke-text">
          // ADICIONAR AO COFRE — busque e abra a página do perfume
        </p>
        <SearchTerminal autoFocus={false} />
      </div>

      {ready && enriched.length === 0 && (
        <div className="mt-16 flex flex-col items-center border border-dashed border-ash py-20 text-center">
          <Vault className="text-smoke-text" size={32} />
          <p className="mt-4 font-mono text-xs tracking-widest text-smoke-text">
            COFRE VAZIO. NENHUM ATIVO REGISTRADO.
          </p>
          <p className="mt-2 max-w-sm font-mono text-[11px] leading-relaxed text-smoke-text/70">
            Busque um perfume acima, abra a página dele e use “ADICIONAR AO
            COFRE” informando o valor que você pagou.
          </p>
        </div>
      )}

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {enriched.map(({ item, perfume, v, delta }) => {
          const meta = VERDICT_META[v.verdict];
          return (
            <div
              key={perfume.id}
              className="card-sweep group relative border border-ash bg-charcoal/60"
            >
              <Link href={`/perfume/${perfume.slug}`} className="block">
                <div className="relative h-40 overflow-hidden border-b border-ash">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={perfume.imagem}
                    alt={perfume.nome}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover opacity-70 transition group-hover:opacity-90 [filter:saturate(0.8)]"
                  />
                  <span
                    className="absolute right-3 top-3 inline-block h-2 w-2 rounded-full led-pulse"
                    style={
                      { backgroundColor: meta.color, "--led-color": meta.led } as React.CSSProperties
                    }
                  />
                </div>
                <div className="p-5">
                  <p className="font-mono text-[10px] tracking-[0.3em] text-smoke-text">
                    {perfume.marca.toUpperCase()} · ADQ. {item.dataCompra}
                  </p>
                  <h3 className="font-display text-2xl text-bone">{perfume.nome}</h3>
                  <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-xs">
                    <div>
                      <p className="text-[9px] tracking-widest text-smoke-text">PAGO</p>
                      <p className="text-bone">{brl(item.valorPago)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] tracking-widest text-smoke-text">MERCADO</p>
                      <p className="text-bone">{brl(v.precoMinimo)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] tracking-widest text-smoke-text">DELTA</p>
                      <p style={{ color: delta >= 0 ? "#00ff9c" : "#ff3b3b" }}>
                        {delta >= 0 ? "+" : ""}
                        {delta.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              </Link>
              <button
                onClick={() => remove(item.perfumeId)}
                aria-label={`Remover ${perfume.nome} do cofre`}
                className="absolute bottom-4 right-4 text-smoke-text/50 transition hover:text-blood"
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
