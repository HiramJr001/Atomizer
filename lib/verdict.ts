import type { Perfume, Verdict, VerdictResult } from "./types";

export const VERDICT_META: Record<
  Verdict,
  {
    label: string;
    color: string;
    smoke: [number, number, number];
    led: string;
  }
> = {
  COMPRAR_AGORA: {
    label: "COMPRAR AGORA",
    color: "#00ff9c",
    smoke: [0.72, 0.62, 0.28], // fumaça dourada
    led: "rgba(0,255,156,0.45)",
  },
  PRECO_JUSTO: {
    label: "PREÇO JUSTO",
    color: "#c9a961",
    smoke: [0.5, 0.48, 0.46], // cinza neutro
    led: "rgba(201,169,97,0.45)",
  },
  ACIMA_DA_MEDIA: {
    label: "ACIMA DA MÉDIA",
    color: "#ff3b3b",
    smoke: [0.62, 0.12, 0.1], // vermelho-sangue
    led: "rgba(255,59,59,0.45)",
  },
  MONITORANDO: {
    label: "MONITORANDO",
    color: "#9a968c",
    smoke: [0.42, 0.4, 0.38], // cinza-fumaça neutro
    led: "rgba(154,150,140,0.4)",
  },
};

/**
 * Regra do veredito:
 *  🟢 COMPRAR AGORA  — preço ≤ 90% da média 90d, ou é mínima histórica
 *  🟡 PREÇO JUSTO    — 90–105% da média
 *  🔴 ACIMA DA MÉDIA — > 105% da média, MESMO sendo a opção mais barata hoje
 */
export function computeVerdict(p: Perfume): VerdictResult {
  const ativos = p.listings.filter((l) => l.disponivel);
  const fonteMaisBarata = ativos.reduce((a, b) =>
    a.precoConvertidoBRL <= b.precoConvertidoBRL ? a : b
  );
  const precoMinimo = fonteMaisBarata.precoConvertidoBRL;

  const janela90 = p.historico.filter((h) => h.d <= 90);
  // sem histórico (perfume recém-descoberto): o preço atual é a única referência
  const media90d = janela90.length
    ? janela90.reduce((s, h) => s + h.preco, 0) / janela90.length
    : precoMinimo;
  const minimaHistorica = Math.min(
    ...p.historico.map((h) => h.preco),
    precoMinimo
  );
  const desvio = Math.sqrt(
    janela90.reduce((s, h) => s + (h.preco - media90d) ** 2, 0) /
      Math.max(janela90.length, 1)
  );
  const zScore = desvio > 0 ? (precoMinimo - media90d) / desvio : 0;
  const descontoVsMedia = ((precoMinimo - media90d) / media90d) * 100;

  let verdict: Verdict;
  let explicacao: string;
  const ratio = precoMinimo / media90d;

  // dias distintos de coleta insuficientes → sem veredito, só observação
  const diasColeta = new Set(p.historico.map((h) => h.d)).size;
  if (diasColeta < 5) {
    return {
      verdict: "MONITORANDO",
      precoMinimo,
      media90d,
      minimaHistorica,
      descontoVsMedia: 0,
      zScore: 0,
      fonteMaisBarata,
      explicacao: `Alvo em observação: ${diasColeta} dia(s) de coleta. O veredito de compra sai após ~5 dias de histórico — os preços são registrados automaticamente a cada ciclo.`,
    };
  }

  if (ratio <= 0.9 || precoMinimo <= minimaHistorica) {
    verdict = "COMPRAR_AGORA";
    explicacao =
      precoMinimo <= minimaHistorica
        ? `Mínima histórica detectada. O menor preço atual (${brl(precoMinimo)}) nunca foi visto na janela monitorada.`
        : `O menor preço atual está ${Math.abs(descontoVsMedia).toFixed(1)}% abaixo da média de 90 dias (${brl(media90d)}). Janela de compra aberta.`;
  } else if (ratio <= 1.05) {
    verdict = "PRECO_JUSTO";
    explicacao = `Preço dentro da faixa normal: ${descontoVsMedia >= 0 ? "+" : ""}${descontoVsMedia.toFixed(1)}% vs. média de 90 dias. Sem urgência — comprar se precisar, esperar se puder.`;
  } else {
    verdict = "ACIMA_DA_MEDIA";
    explicacao = `Atenção: mesmo a fonte mais barata (${fonteMaisBarata.fonteLabel}) está ${descontoVsMedia.toFixed(1)}% ACIMA da média de 90 dias (${brl(media90d)}). Já esteve em ${brl(minimaHistorica)}. Recomendação: aguardar.`;
  }

  return {
    verdict,
    precoMinimo,
    media90d,
    minimaHistorica,
    descontoVsMedia,
    zScore,
    fonteMaisBarata,
    explicacao,
  };
}

export function brl(v: number): string {
  return v.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

export function usd(v: number): string {
  return v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

export const MARKET_FLAG: Record<string, string> = {
  PY: "🇵🇾",
  BR: "🇧🇷",
  US: "🇺🇸",
};
