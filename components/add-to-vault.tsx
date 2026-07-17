"use client";

import { useState } from "react";
import { Lock, Check } from "lucide-react";
import { useVault } from "@/lib/vault";
import { PERFUMES } from "@/lib/data";

export function AddToVaultButton({
  perfumeId,
  precoAtual,
}: {
  perfumeId: string;
  precoAtual: number;
}) {
  const { add, has, ready } = useVault();
  const [open, setOpen] = useState(false);
  const [valorPago, setValorPago] = useState(String(precoAtual));
  // aceita id de mock ("1") ou slug vindo da API — o Vault guarda sempre o slug
  const perfume = PERFUMES.find((p) => p.id === perfumeId || p.slug === perfumeId);

  if (!ready || !perfume) return null;

  if (has(perfume.slug) || has(perfumeId)) {
    return (
      <span className="inline-flex items-center gap-2 border border-gold/40 bg-gold/10 px-5 py-3 font-mono text-xs tracking-[0.3em] text-gold">
        <Check size={13} /> NO COFRE
      </span>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 border border-ash px-5 py-3 font-mono text-xs tracking-[0.3em] text-smoke-text transition hover:border-gold/60 hover:text-gold"
      >
        <Lock size={13} /> ADICIONAR AO COFRE
      </button>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2 border border-gold/40 bg-charcoal/80 p-2 font-mono text-xs">
      <span className="px-2 tracking-widest text-smoke-text">VALOR PAGO R$</span>
      <input
        autoFocus
        value={valorPago}
        onChange={(e) => setValorPago(e.target.value.replace(/[^\d.,]/g, ""))}
        className="w-24 border border-ash bg-void px-2 py-2 text-bone focus:border-phosphor/60 focus:outline-none"
        inputMode="decimal"
      />
      <button
        onClick={() => {
          const v = parseFloat(valorPago.replace(",", "."));
          if (!Number.isFinite(v) || v <= 0) return;
          add({
            perfumeId: perfume.slug,
            valorPago: v,
            dataCompra: new Date().toISOString().slice(0, 10),
            tamanhoMl: perfume.tamanhoMl,
            quantidade: 1,
          });
          setOpen(false);
        }}
        className="border border-phosphor/50 bg-phosphor/10 px-4 py-2 tracking-widest text-phosphor transition hover:bg-phosphor/20"
      >
        TRAVAR
      </button>
      <button
        onClick={() => setOpen(false)}
        className="px-2 tracking-widest text-smoke-text hover:text-bone"
      >
        X
      </button>
    </div>
  );
}
