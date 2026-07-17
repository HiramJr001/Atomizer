import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, TrendingDown, TrendingUp } from "lucide-react";
import { USD_BRL } from "@/lib/data";
import { getPerfumeBySlug } from "@/lib/source";
import { computeVerdict, VERDICT_META, brl, usd, MARKET_FLAG } from "@/lib/verdict";
import { SmokeBackground } from "@/components/ui/spooky-smoke-animation";
import { DecodeText } from "@/components/ui/decode-text";
import { VerdictBadge } from "@/components/verdict-badge";
import { PriceChart } from "@/components/price-chart";
import { AddToVaultButton } from "@/components/add-to-vault";
import { ScanButton } from "@/components/scan-button";
import { gerarDescricao, gerarHistoria } from "@/lib/dossier";

export const dynamic = "force-dynamic"; // banco local: leitura instantânea, sempre fresca

export default async function PerfumePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const perfume = await getPerfumeBySlug(slug);
  if (!perfume) notFound();

  const v = computeVerdict(perfume);
  const meta = VERDICT_META[v.verdict];
  const listingsOrdenados = [...perfume.listings].sort(
    (a, b) => a.precoConvertidoBRL - b.precoConvertidoBRL
  );

  return (
    <div className="relative">
      {/* HERO — fumaça tintada pelo veredito */}
      <section className="relative min-h-[70vh] overflow-hidden noise scanlines">
        <SmokeBackground smokeColor={meta.smoke} intensity={0.5} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-void" />

        <div className="relative z-10 mx-auto grid max-w-6xl gap-10 px-6 pb-16 pt-20 md:grid-cols-[1fr_380px]">
          <div>
            <p className="font-mono text-[11px] tracking-[0.5em] text-smoke-text">
              {[
                perfume.marca.toUpperCase(),
                perfume.anoLancamento ? String(perfume.anoLancamento) : null,
                perfume.perfumista ? perfume.perfumista.toUpperCase() : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <h1 className="mt-3 font-display text-6xl font-black leading-none text-bone md:text-8xl">
              {perfume.nome}
            </h1>
            <p className="mt-2 font-mono text-xs tracking-[0.3em] text-gold">
              {[
                perfume.concentracao ? perfume.concentracao.toUpperCase() : null,
                perfume.tamanhoMl ? `${perfume.tamanhoMl}ML` : null,
                perfume.genero ? perfume.genero.toUpperCase() : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <VerdictBadge verdict={v.verdict} size="lg" />
              {(perfume.listings.length < 2 || !perfume.piramide.topo.length) && (
                <ScanButton slug={perfume.slug} />
              )}
            </div>

            <div className="mt-8 grid max-w-md grid-cols-2 gap-px border border-ash bg-ash font-mono">
              <div className="bg-void p-4">
                <p className="text-[10px] tracking-widest text-smoke-text">
                  MENOR PREÇO AGORA
                </p>
                <p className="mt-1 text-2xl text-bone">
                  <DecodeText text={brl(v.precoMinimo)} />
                </p>
                <p className="mt-1 text-[10px] text-smoke-text">
                  {MARKET_FLAG[v.fonteMaisBarata.mercado]}{" "}
                  {v.fonteMaisBarata.fonteLabel}
                </p>
              </div>
              <div className="bg-void p-4">
                <p className="text-[10px] tracking-widest text-smoke-text">
                  MÉDIA 90 DIAS
                </p>
                <p className="mt-1 text-2xl text-smoke-text">
                  <DecodeText text={brl(v.media90d)} />
                </p>
                <p
                  className="mt-1 flex items-center gap-1 text-[10px]"
                  style={{ color: meta.color }}
                >
                  {v.descontoVsMedia <= 0 ? (
                    <TrendingDown size={11} />
                  ) : (
                    <TrendingUp size={11} />
                  )}
                  {v.descontoVsMedia >= 0 ? "+" : ""}
                  {v.descontoVsMedia.toFixed(1)}% vs. média · z ={" "}
                  {v.zScore.toFixed(2)}
                </p>
              </div>
            </div>

            <p
              className="mt-6 max-w-lg border-l-2 py-2 pl-4 font-mono text-xs leading-relaxed text-smoke-text"
              style={{ borderColor: meta.color }}
            >
              {v.explicacao}
            </p>

            <div className="mt-8">
              <AddToVaultButton perfumeId={perfume.id} precoAtual={v.precoMinimo} />
            </div>
          </div>

          {/* frasco */}
          <div className="card-sweep relative hidden overflow-hidden border border-ash md:block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={perfume.imagem}
              alt={`Frasco de ${perfume.nome}`}
              decoding="async"
              className="h-full w-full object-cover opacity-90 [filter:contrast(1.05)_saturate(0.85)]"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent p-4 pt-10">
              <p className="font-mono text-[10px] tracking-widest text-bone [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">
                MÍNIMA HISTÓRICA · {brl(v.minimaHistorica)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CORPO */}
      <section className="mx-auto grid max-w-6xl gap-10 px-6 py-16 md:grid-cols-[1fr_340px]">
        <div className="space-y-10">
          <PriceChart
            historico={perfume.historico}
            media90d={Math.round(v.media90d)}
            color={meta.color}
          />

          {/* tabela de fontes */}
          <div className="border border-ash bg-charcoal/60">
            <h3 className="border-b border-ash px-5 py-3 font-mono text-[11px] tracking-[0.4em] text-smoke-text">
              // FONTES ATIVAS ({listingsOrdenados.length})
            </h3>
            <table className="w-full font-mono text-sm">
              <tbody>
                {listingsOrdenados.map((l, i) => (
                  <tr
                    key={l.fonte}
                    className="border-b border-ash/40 transition last:border-0 hover:bg-graphite/60"
                  >
                    <td className="px-5 py-4 text-lg">{MARKET_FLAG[l.mercado]}</td>
                    <td className="py-4 text-bone">
                      {l.fonteLabel}
                      {i === 0 && (
                        <span className="ml-3 border border-gold/40 bg-gold/10 px-2 py-0.5 text-[9px] tracking-widest text-gold">
                          MAIS BARATO
                        </span>
                      )}
                    </td>
                    <td className="py-4 text-right text-smoke-text">
                      {l.moeda === "USD" ? usd(l.precoAtual) : "—"}
                    </td>
                    <td className="py-4 text-right text-bone">
                      {brl(l.precoConvertidoBRL)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <a
                        href={l.urlProduto}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-phosphor transition hover:text-bone"
                      >
                        IR <ExternalLink size={11} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-ash/40 px-5 py-3 font-mono text-[10px] text-smoke-text">
              * Cotação do dia: US$ 1 = R$ {USD_BRL.toFixed(2)}. Compras no
              Paraguai estão sujeitas à cota de importação (US$ 500 terrestre)
              — acima disso, incidem impostos que alteram o veredito na
              prática.
            </p>
          </div>

          {/* história */}
          <div>
            <h3 className="mb-3 font-mono text-[11px] tracking-[0.4em] text-smoke-text">
              // DOSSIÊ
            </h3>
            <p className="font-display text-xl italic leading-relaxed text-bone">
              {gerarDescricao(perfume)}
            </p>
            <p className="mt-4 max-w-2xl font-mono text-xs leading-relaxed text-smoke-text">
              {perfume.historia || gerarHistoria(perfume, v)}
            </p>
          </div>
        </div>

        {/* pirâmide olfativa */}
        <aside>
          <h3 className="mb-4 font-mono text-[11px] tracking-[0.4em] text-smoke-text">
            // PIRÂMIDE OLFATIVA
          </h3>
          <div className="space-y-px border border-ash bg-ash">
            {(
              [
                ["SAÍDA", perfume.piramide.topo],
                ["CORAÇÃO", perfume.piramide.coracao],
                ["FUNDO", perfume.piramide.fundo],
              ] as const
            ).map(([label, notas]) => (
              <div key={label} className="bg-void p-5">
                <p className="font-mono text-[10px] tracking-[0.4em] text-gold">
                  {label}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {notas.map((n) => (
                    <span
                      key={n}
                      className="border border-ash px-3 py-1 font-display text-sm italic text-bone"
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-8 border border-ash bg-charcoal/60 p-5 font-mono text-[11px] leading-relaxed text-smoke-text">
            <p className="tracking-[0.4em] text-smoke-text">// PROTOCOLO</p>
            <p className="mt-3">
              O Atomizer compara o menor preço disponível contra a média móvel
              de 90 dias — <span className="text-blood">sempre</span>. Ser a
              opção mais barata de hoje não significa estar barato.
            </p>
          </div>
        </aside>
      </section>

      <div className="mx-auto max-w-6xl px-6 pb-16">
        <Link
          href="/"
          className="font-mono text-xs tracking-widest text-smoke-text transition hover:text-phosphor"
        >
          &lt; VOLTAR À CENTRAL
        </Link>
      </div>
    </div>
  );
}
