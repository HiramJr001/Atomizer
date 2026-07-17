/** Leitura/gravação sobre o banco JSON — devolve objetos Perfume do front. */
import { banco, persistir, hoje, USD_BRL, type PerfumeReg } from "./db";
import { slugify } from "./brands";
import type { Achado } from "./scrapers";
import type { Perfume, PricePoint } from "@/lib/types";

function brlDe(a: Achado): number {
  if (a.precoBrl) return Math.round(a.precoBrl);
  return Math.round(a.moeda === "USD" ? a.preco * USD_BRL : a.preco);
}

function historicoDe(reg: PerfumeReg): PricePoint[] {
  const agora = Date.now();
  return Object.entries(reg.historico)
    .map(([dia, preco]) => ({
      d: Math.max(0, Math.round((agora - new Date(`${dia}T00:00:00Z`).getTime()) / 86400000)),
      preco,
    }))
    .sort((a, b) => b.d - a.d);
}

function montar(reg: PerfumeReg): Perfume {
  return {
    id: reg.slug,
    slug: reg.slug,
    nome: reg.nome,
    marca: reg.marca,
    anoLancamento: 0,
    perfumista: "",
    genero: (reg.genero as Perfume["genero"]) ?? "Compartilhável",
    concentracao: reg.concentracao ?? "",
    tamanhoMl: reg.tamanhoMl ?? 0,
    descricao: reg.descricao ?? "",
    historia: "",
    imagem: reg.imagem ?? "",
    piramide: reg.piramide ?? { topo: [], coracao: [], fundo: [] },
    aliases: reg.aliases,
    listings: reg.listings
      .filter((l) => l.disponivel)
      .map((l) => ({
        fonte: l.fonte,
        fonteLabel: l.fonteLabel,
        mercado: l.mercado,
        precoAtual: l.precoAtual,
        moeda: l.moeda,
        precoConvertidoBRL: l.precoBrl,
        urlProduto: l.url,
        disponivel: true,
      })),
    historico: historicoDe(reg),
  };
}

export function todosPerfumes(): Perfume[] {
  return Object.values(banco().perfumes)
    .sort((a, b) => (a.criadoEm < b.criadoEm ? 1 : -1))
    .map(montar)
    .filter((p) => p.listings.length > 0);
}

export function perfumePorSlug(slug: string): Perfume | null {
  const reg = banco().perfumes[slug];
  return reg ? montar(reg) : null;
}

export function contarPerfumes(): number {
  return Object.keys(banco().perfumes).length;
}

export function buscarNoCatalogo(q: string, limite = 8): Perfume[] {
  const qs = slugify(q);
  const tokens = qs.split("-").filter(Boolean);
  if (!tokens.length) return [];
  const pontuados = Object.values(banco().perfumes)
    .map((reg) => {
      const alvo = slugify(
        `${reg.marca} ${reg.nome} ${reg.aliases.join(" ")}`
      );
      const acertos = tokens.filter((t) => alvo.includes(t)).length;
      return { reg, acertos };
    })
    .filter((x) => x.acertos === tokens.length || (tokens.length > 1 && x.acertos >= tokens.length - 1))
    .sort((a, b) => b.acertos - a.acertos);
  return pontuados.slice(0, limite).map((x) => montar(x.reg)).filter((p) => p.listings.length > 0);
}

/** Persiste um grupo de achados (mesmo perfume em fontes diferentes). */
export function salvarGrupo(grupo: Achado[], aliasBusca?: string): string {
  const ref = grupo[0];
  const slug = slugify(
    `${ref.marca} ${ref.nome}${ref.tamanhoMl ? ` ${ref.tamanhoMl}` : ""}`
  );
  const b = banco();
  const comFicha = grupo.find((g) => g.piramide || g.descricao);
  const comImagem = grupo.find((g) => g.imagem);
  const comGenero = grupo.find((g) => g.genero);
  const comConc = grupo.find((g) => g.concentracao);

  let reg = b.perfumes[slug];
  if (!reg) {
    reg = {
      slug,
      nome: ref.nome,
      marca: ref.marca,
      concentracao: ref.concentracao ?? comConc?.concentracao,
      tamanhoMl: ref.tamanhoMl,
      genero: ref.genero ?? comGenero?.genero,
      imagem: comImagem?.imagem,
      descricao: comFicha?.descricao,
      piramide: comFicha?.piramide,
      aliases: aliasBusca ? [aliasBusca] : [],
      criadoEm: new Date().toISOString(),
      listings: [],
      historico: {},
    };
    b.perfumes[slug] = reg;
  } else {
    if (!reg.piramide && comFicha?.piramide) reg.piramide = comFicha.piramide;
    if (!reg.descricao && comFicha?.descricao) reg.descricao = comFicha.descricao;
    if (!reg.imagem && comImagem?.imagem) reg.imagem = comImagem.imagem;
    if (!reg.genero && comGenero?.genero) reg.genero = comGenero.genero;
    if (!reg.concentracao && comConc?.concentracao) reg.concentracao = comConc.concentracao;
    if (aliasBusca && !reg.aliases.includes(aliasBusca)) reg.aliases.push(aliasBusca);
  }

  let menorBrl = Infinity;
  for (const a of grupo) {
    const brl = brlDe(a);
    menorBrl = Math.min(menorBrl, brl);
    const existente = reg.listings.find((l) => l.fonte === a.fonte);
    if (existente) {
      existente.precoAtual = a.preco;
      existente.precoBrl = brl;
      existente.url = a.url;
      existente.disponivel = true;
      existente.atualizadoEm = new Date().toISOString();
    } else {
      reg.listings.push({
        fonte: a.fonte,
        fonteLabel: a.fonteLabel,
        mercado: a.mercado,
        precoAtual: a.preco,
        moeda: a.moeda,
        precoBrl: brl,
        url: a.url,
        disponivel: true,
        atualizadoEm: new Date().toISOString(),
      });
    }
  }
  if (Number.isFinite(menorBrl)) {
    const dia = hoje();
    reg.historico[dia] = Math.min(reg.historico[dia] ?? Infinity, menorBrl);
  }
  persistir();
  return slug;
}
