/** Dossiê sintetizado — SÓ a partir de dados reais coletados (sem inventar
 *  ano, perfumista ou história). Quando a fonte enciclopédica entrar
 *  (Claude API, fase 2), este gerador vira fallback. */
import type { Perfume, VerdictResult } from "./types";
import { brl } from "./verdict";

const FAMILIA: Record<string, string> = {
  baunilha: "gourmand", vanilla: "gourmand", caramelo: "gourmand",
  praline: "gourmand", chocolate: "gourmand", café: "gourmand", coffee: "gourmand",
  tabaco: "âmbar-especiado", tobacco: "âmbar-especiado", âmbar: "âmbar-especiado",
  amber: "âmbar-especiado", oud: "amadeirado-oriental", sândalo: "amadeirado",
  sandalwood: "amadeirado", cedro: "amadeirado", cedar: "amadeirado",
  vetiver: "amadeirado", bergamota: "cítrico", bergamot: "cítrico",
  limão: "cítrico", lemon: "cítrico", lavanda: "aromático", lavender: "aromático",
  rosa: "floral", rose: "floral", jasmim: "floral", jasmine: "floral",
  tuberosa: "floral-intenso", tuberose: "floral-intenso", íris: "floral-empoado",
  iris: "floral-empoado", pimenta: "especiado", pepper: "especiado",
  canela: "especiado", cinnamon: "especiado",
};

function familiaDe(p: Perfume): string | null {
  const contagem = new Map<string, number>();
  const todas = [...p.piramide.topo, ...p.piramide.coracao, ...p.piramide.fundo];
  for (const nota of todas) {
    for (const [chave, fam] of Object.entries(FAMILIA)) {
      if (nota.toLowerCase().includes(chave)) {
        contagem.set(fam, (contagem.get(fam) ?? 0) + 1);
      }
    }
  }
  const top = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

export function gerarDescricao(p: Perfume): string {
  if (p.descricao) return p.descricao;
  const partes: string[] = [];
  const fam = familiaDe(p);
  const abertura = p.piramide.topo.slice(0, 3).join(", ");
  const fundo = p.piramide.fundo.slice(0, 3).join(", ");
  if (abertura && fundo) {
    partes.push(
      `Abre com ${abertura.toLowerCase()} e assenta num fundo de ${fundo.toLowerCase()}${fam ? ` — perfil ${fam}` : ""}.`
    );
  } else if (fam) {
    partes.push(`Fragrância de perfil ${fam}.`);
  }
  if (p.concentracao) {
    partes.push(`${p.concentracao}${p.tamanhoMl ? ` em frasco de ${p.tamanhoMl}ml` : ""}.`);
  }
  return partes.join(" ") || `${p.nome}, de ${p.marca}.`;
}

export function gerarHistoria(p: Perfume, v: VerdictResult): string {
  const mercados = [...new Set(p.listings.map((l) => l.mercado))];
  const nomes: Record<string, string> = { PY: "Paraguai", US: "Estados Unidos", BR: "Brasil" };
  const onde = mercados.map((m) => nomes[m] ?? m).join(" e ");
  const partes = [
    `${p.nome} (${p.marca}) está sob vigilância do Atomizer em ${mercados.length} ${mercados.length === 1 ? "mercado" : "mercados"}: ${onde}.`,
    `Menor preço atual: ${brl(v.precoMinimo)} via ${v.fonteMaisBarata.fonteLabel}.`,
  ];
  const dias = new Set(p.historico.map((h) => h.d)).size;
  partes.push(
    dias >= 5
      ? `Histórico com ${dias} dias de coleta — o veredito compara sempre contra a média móvel de 90 dias.`
      : `Coleta iniciada há pouco (${dias} ${dias === 1 ? "dia" : "dias"}) — o veredito de compra amadurece com o histórico.`
  );
  partes.push(
    "Ano de lançamento, perfumista e contexto oficial entram quando a fonte enciclopédica for conectada."
  );
  return partes.join(" ");
}
