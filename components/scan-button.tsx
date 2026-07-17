"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Radar } from "lucide-react";

/** Aparece quando o alvo está incompleto (1 fonte ou sem ficha).
 *  Um clique dispara o scan profundo: todas as fontes + pirâmide + imagem. */
export function ScanButton({ slug }: { slug: string }) {
  const [estado, setEstado] = useState<"idle" | "scanning" | "done" | "erro">("idle");
  const router = useRouter();

  if (estado === "done") return null;

  return (
    <button
      onClick={async () => {
        if (estado === "scanning") return;
        setEstado("scanning");
        try {
          const res = await fetch(`/api/scan?slug=${encodeURIComponent(slug)}`, {
            method: "POST",
          });
          if (!res.ok) throw new Error();
          setEstado("done");
          router.refresh();
        } catch {
          setEstado("erro");
          setTimeout(() => setEstado("idle"), 2500);
        }
      }}
      disabled={estado === "scanning"}
      className="inline-flex items-center gap-3 border border-phosphor/50 bg-phosphor/10 px-5 py-3 font-mono text-xs tracking-[0.3em] text-phosphor transition hover:bg-phosphor/20 disabled:opacity-80"
    >
      <Radar size={14} className={estado === "scanning" ? "animate-spin" : ""} />
      {estado === "scanning"
        ? "VARRENDO TODAS AS FONTES…"
        : estado === "erro"
          ? "FONTES INDISPONÍVEIS — TENTAR DE NOVO"
          : "SCAN — COMPLETAR FONTES E FICHA"}
    </button>
  );
}
