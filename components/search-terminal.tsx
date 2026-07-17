"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VERDICT_META, brl, MARKET_FLAG, computeVerdict } from "@/lib/verdict";
import type { Perfume } from "@/lib/types";

interface Hit {
  slug: string;
  nome: string;
  marca: string;
  concentracao: string;
  tamanhoMl: number;
  precoMinimo: number;
  mercado: string;
  cor: string;
}

function paraHit(p: Perfume): Hit {
  const v = computeVerdict(p);
  return {
    slug: p.slug,
    nome: p.nome,
    marca: p.marca,
    concentracao: p.concentracao,
    tamanhoMl: p.tamanhoMl,
    precoMinimo: v.precoMinimo,
    mercado: v.fonteMaisBarata.mercado,
    cor: VERDICT_META[v.verdict].color,
  };
}

export function SearchTerminal({ autoFocus = true }: { autoFocus?: boolean }) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [scanning, setScanning] = useState(false);
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);

  // busca no catálogo local (instantânea) enquanto digita
  useEffect(() => {
    if (!query.trim()) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(query)}&live=false`,
          { signal: ctrl.signal }
        );
        if (!res.ok) throw new Error();
        const data: Perfume[] = await res.json();
        setHits(data.map(paraHit));
      } catch {
        /* digitação rápida — próxima tecla refaz */
      }
    }, 150);
    return () => clearTimeout(t);
  }, [query]);

  /** o 1º resultado cobre a busca? (todos os tokens presentes) */
  const hitCobreQuery = (h: Hit | undefined): boolean => {
    if (!h) return false;
    const alvo = `${h.marca} ${h.nome}`
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    return query
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .split(/\s+/)
      .filter((t) => t.length >= 3)
      .every((t) => alvo.includes(t));
  };

  const varrerAoVivo = async () => {
    if (query.trim().length < 3 || scanning) return;
    setScanning(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&live=true`);
      const data: Perfume[] = await res.json();
      if (data[0]) router.push(`/perfume/${data[0].slug}`);
      else setHits([]);
    } catch {
      /* fontes fora do ar */
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="relative w-full max-w-2xl">
      <div className="flex items-center gap-3 border border-ash bg-charcoal/80 px-5 py-4 backdrop-blur-sm transition focus-within:border-phosphor/60">
        <span className="font-mono text-phosphor">&gt;</span>
        <input
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            // só navega se o resultado realmente cobre o que foi digitado;
            // senão, ENTER = varredura ao vivo (mesmo com sugestões parecidas)
            if (hitCobreQuery(hits[0])) router.push(`/perfume/${hits[0].slug}`);
            else varrerAoVivo();
          }}
          placeholder="digite o nome do perfume… (erros de digitação são bem-vindos)"
          className="w-full bg-transparent font-mono text-sm text-bone placeholder:text-smoke-text/60 focus:outline-none"
          spellCheck={false}
        />
        <span className="h-4 w-2 bg-phosphor cursor-blink" />
      </div>

      {query && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto border border-ash bg-void shadow-[0_16px_48px_rgba(0,0,0,0.85)]">
          {scanning ? (
            <p className="px-5 py-4 font-mono text-xs text-phosphor">
              <span className="cursor-blink">▓</span> VARRENDO REDE — fontes em
              🇵🇾 🇺🇸 em paralelo…
            </p>
          ) : hits.length === 0 ? (
            <p className="px-5 py-4 font-mono text-xs text-smoke-text">
              // nenhum alvo no catálogo — pressione ENTER para varrer as
              fontes ao vivo
            </p>
          ) : (
            hits.map((h) => (
              <Link
                key={h.slug}
                href={`/perfume/${h.slug}`}
                className="card-sweep flex items-center justify-between gap-4 border-b border-ash/50 px-5 py-3 transition last:border-0 hover:bg-graphite"
              >
                <div>
                  <span className="font-display text-lg text-bone">{h.nome}</span>
                  <span className="ml-3 font-mono text-[11px] tracking-widest text-smoke-text">
                    {h.marca.toUpperCase()}
                    {h.concentracao ? ` · ${h.concentracao}` : ""}
                    {h.tamanhoMl ? ` · ${h.tamanhoMl}ML` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="text-bone">
                    {h.precoMinimo ? brl(h.precoMinimo) : ""}
                  </span>
                  <span>{MARKET_FLAG[h.mercado] ?? ""}</span>
                  <span style={{ color: h.cor }}>●</span>
                </div>
              </Link>
            ))
          )}
          {!scanning && query.trim().length >= 3 && (
            <button
              onClick={varrerAoVivo}
              className="block w-full border-t border-phosphor/25 bg-phosphor/5 px-5 py-3 text-left font-mono text-xs tracking-widest text-phosphor transition hover:bg-phosphor/15"
            >
              ⟶ VARRER REDE POR &quot;{query.trim()}&quot;
            </button>
          )}
        </div>
      )}
    </div>
  );
}
