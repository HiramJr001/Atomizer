import Link from "next/link";
import { Globe } from "@/components/ui/cobe-globe";
import { SearchTerminal } from "@/components/search-terminal";
import { getPerfumes } from "@/lib/source";
import { computeVerdict, VERDICT_META, brl } from "@/lib/verdict";

export const dynamic = "force-dynamic"; // banco local: leitura instantânea, sempre fresca

export default async function Home() {
  const perfumes = await getPerfumes();
  return (
    <div className="relative min-h-[calc(100vh-3rem)] overflow-hidden noise">
      {/* globo ao fundo */}
      <div className="pointer-events-auto absolute left-1/2 top-24 z-0 w-[720px] max-w-[130vw] -translate-x-1/2 opacity-70 md:top-10">
        <Globe />
      </div>
      <div className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-void/30 via-void/60 to-void" />

      <section className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-6 pt-40 text-center md:pt-56">
        <p className="mb-4 font-mono text-[11px] tracking-[0.5em] text-phosphor">
          /// REDE DE INTELIGÊNCIA GLOBAL DE PREÇOS ///
        </p>
        <h1 className="font-display text-5xl font-black leading-none text-bone md:text-7xl">
          O mercado inteiro.
          <br />
          <span className="italic text-gold">Um frasco por vez.</span>
        </h1>
        <p className="mt-6 max-w-xl font-mono text-xs leading-relaxed text-smoke-text">
          Três praças sob vigilância contínua — 🇵🇾 Paraguai · 🇧🇷 Brasil · 🇺🇸
          EUA. Preço atual vs. média histórica, sempre. Mesmo o &quot;mais
          barato&quot; pode estar caro.
        </p>

        <div className="mt-10 w-full max-w-2xl">
          <SearchTerminal />
        </div>
      </section>

      {/* monitorados */}
      <section className="relative z-10 mx-auto max-w-6xl px-6 pb-24 pt-24">
        <h2 className="mb-6 font-mono text-[11px] tracking-[0.4em] text-smoke-text">
          // ALVOS SOB MONITORAMENTO
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {perfumes.map((p) => {
            const v = computeVerdict(p);
            const meta = VERDICT_META[v.verdict];
            return (
              <Link
                key={p.id}
                href={`/perfume/${p.slug}`}
                className="card-sweep group relative border border-ash bg-charcoal/60 p-5 transition hover:border-gold/50"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.3em] text-smoke-text">
                      {p.marca.toUpperCase()}
                      {p.tamanhoMl ? ` · ${p.tamanhoMl}ML` : ""}
                    </p>
                    <h3 className="font-display text-2xl text-bone chroma">
                      {p.nome}
                    </h3>
                  </div>
                  <span
                    className="mt-1 inline-block h-2 w-2 rounded-full led-pulse"
                    style={
                      {
                        backgroundColor: meta.color,
                        "--led-color": meta.led,
                      } as React.CSSProperties
                    }
                  />
                </div>
                <div className="mt-6 flex items-end justify-between font-mono">
                  <div>
                    <p className="text-[10px] tracking-widest text-smoke-text">
                      MENOR PREÇO
                    </p>
                    <p className="text-xl text-bone">{brl(v.precoMinimo)}</p>
                  </div>
                  <p
                    className="text-[10px] tracking-widest"
                    style={{ color: meta.color }}
                  >
                    {meta.label}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
