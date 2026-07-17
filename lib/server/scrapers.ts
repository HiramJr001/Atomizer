/** Scrapers das fontes — cheerio (rápido) + fetch nativo, tudo paralelo.
 *  Fontes escolhidas por serem renderizadas no servidor, sem anti-bot:
 *  🇵🇾 comprasparaguai.com.br (agregador de lojas do Paraguai)
 *  🇺🇸 perfume.com (página de marca lista tudo com preço)
 */
import * as cheerio from "cheerio";
import { separarMarca, slugify } from "./brands";

export interface Achado {
  nome: string;
  marca: string;
  preco: number;
  moeda: "USD" | "BRL";
  precoBrl?: number;
  url: string;
  mercado: "PY" | "US" | "BR";
  fonte: string;
  fonteLabel: string;
  tamanhoMl?: number;
  concentracao?: string;
  imagem?: string;
  piramide?: { topo: string[]; coracao: string[]; fundo: string[] };
  descricao?: string;
  genero?: string;
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

async function fetchHtml(url: string, timeoutMs = 9000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
      },
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

const RE_ML = /(\d{2,4})\s*ml/i;
const RE_OZ = /([\d.]+)\s*(?:oz|ounce)/i;
const RE_USD_BR = /US?\$\s*([\d.]+,\d{2}|[\d.,]+)/;
const RE_BRL = /R\$\s*([\d.]+,\d{2}|[\d.,]+)/;
const RE_PRECO_US = /\$\s*([\d,]+\.\d{2})/;
const RE_ASLOW = /As low as\s*\$\s*([\d,]+\.\d{2})/i;

const ptFloat = (s: string): number =>
  parseFloat(s.replace(/\./g, "").replace(",", "."));
const usFloat = (s: string): number => parseFloat(s.replace(/,/g, ""));
const ozParaMl = (oz: number): number => Math.round(oz * 29.5735);

function limparTituloCP(titulo: string) {
  let t = titulo.replace(/^Perfume\s+/i, "").trim();
  const ml = RE_ML.exec(t)?.[1];
  t = t.replace(RE_ML, "");
  t = t.replace(/\b(Masculino|Feminino|Unissex|Unisex)\b/gi, "");
  const conc = /\b(Eau de Parfum|Eau de Toilette|Parfum|EDP|EDT|Extrait|Cologne)\b/i.exec(t)?.[1];
  if (conc) t = t.replace(conc, "");
  const { marca, nome } = separarMarca(t);
  return { marca, nome, conc, ml: ml ? parseInt(ml) : undefined };
}

/* ------------------------------------------------------------------ */
/* 🇵🇾 Compras Paraguai                                                */
/* ------------------------------------------------------------------ */

export async function buscarComprasParaguai(query: string): Promise<Achado[]> {
  const base = "https://www.comprasparaguai.com.br";
  let html = await fetchHtml(`${base}/busca/?q=${encodeURIComponent(query)}`);
  let achados = html ? parseCP(html, base) : [];
  if (!achados.length && query.split(" ").length > 2) {
    const curto = query.split(" ").slice(0, 2).join(" ");
    html = await fetchHtml(`${base}/busca/?q=${encodeURIComponent(curto)}`);
    achados = html ? parseCP(html, base) : [];
  }
  return achados;
}

function parseCP(html: string, base: string): Achado[] {
  const $ = cheerio.load(html);
  const out: Achado[] = [];
  const vistos = new Set<string>();
  $('a[href*="/perfume-"]').each((_, el) => {
    const a = $(el);
    const href = (a.attr("href") ?? "").split("?")[0];
    if (!/\/perfume-[a-z0-9-]+_\d+\/?$/.test(href) || vistos.has(href)) return;
    const titulo = (a.attr("title") || a.text() || "").replace(/\s+/g, " ").trim();
    if (titulo.length < 8) return;
    vistos.add(href);
    // preço no container ancestral
    let cont = a.parent();
    let texto = "";
    for (let i = 0; i < 4 && cont.length; i++) {
      texto = cont.text();
      if (RE_USD_BR.test(texto) || RE_BRL.test(texto)) break;
      cont = cont.parent();
    }
    const mUsd = RE_USD_BR.exec(texto);
    const mBrl = RE_BRL.exec(texto);
    if (!mUsd && !mBrl) return;
    const img = cont.find("img[data-src], img[src]").first();
    let imgUrl = img.attr("data-src") || img.attr("src") || undefined;
    if (imgUrl?.includes("loading-images")) imgUrl = img.attr("data-src") || undefined;
    if (imgUrl) imgUrl = imgUrl.replace(/_\d+x\d+(\.\w+)$/, "$1");
    const { marca, nome, conc, ml } = limparTituloCP(titulo);
    out.push({
      nome, marca,
      preco: mUsd ? ptFloat(mUsd[1]) : ptFloat(mBrl![1]),
      moeda: mUsd ? "USD" : "BRL",
      precoBrl: mBrl ? ptFloat(mBrl[1]) : undefined,
      url: href.startsWith("http") ? href : base + href,
      mercado: "PY", fonte: "comprasparaguai", fonteLabel: "Compras Paraguai",
      tamanhoMl: ml, concentracao: conc, imagem: imgUrl,
    });
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* 🇺🇸 Perfume.com — página de marca lista tudo com "As low as $X"     */
/* ------------------------------------------------------------------ */

/** apelidos de marca → slug da página no perfume.com */
const PC_ALIAS: Record<string, string> = {
  dior: "christian-dior",
  armani: "giorgio-armani",
  ysl: "yves-saint-laurent",
  boss: "hugo-boss",
  mugler: "thierry-mugler",
  ch: "carolina-herrera",
};

export async function buscarPerfumeCom(query: string): Promise<Achado[]> {
  const base = "https://www.perfume.com";
  const { marca, nome } = separarMarca(query);
  const tokens = slugify(nome).split("-").filter((t) => t.length >= 3);
  const slugMarca = slugify(marca);
  for (const candidato of [slugMarca, PC_ALIAS[slugMarca]].filter(Boolean)) {
    const html = await fetchHtml(`${base}/${candidato}`);
    if (!html) continue;
    const achados = parsePC(html, base, tokens);
    if (achados.length) return achados;
  }
  return [];
}

function parsePC(html: string, base: string, filtro: string[]): Achado[] {
  const $ = cheerio.load(html);
  const out: Achado[] = [];
  const vistos = new Set<string>();
  $("a[href]").each((_, el) => {
    const a = $(el);
    const href = (a.attr("href") ?? "").split("?")[0].replace(base, "");
    if (!/^\/[a-z0-9-]+\/[a-z0-9-]+\/(?:men-cologne|women-perfume)/.test(href)) return;
    if (vistos.has(href)) return;
    const titulo = a.text().replace(/\s+/g, " ").trim();
    if (titulo.length < 3) return;
    if (filtro.length) {
      const tSlug = slugify(titulo);
      if (!filtro.every((tok) => tSlug.includes(tok))) return;
    }
    let cont = a.parent();
    let texto = "";
    for (let i = 0; i < 4 && cont.length; i++) {
      texto = cont.text();
      if (RE_ASLOW.test(texto)) break;
      cont = cont.parent();
    }
    const m = RE_ASLOW.exec(texto);
    if (!m) return;
    vistos.add(href);
    const { marca, nome } = separarMarca(titulo);
    const img = cont.find("img[src]").first().attr("src") || undefined;
    const genero = /Unisex/i.test(texto)
      ? "Compartilhável"
      : /Women/i.test(texto)
        ? "Feminino"
        : /Men/i.test(texto)
          ? "Masculino"
          : undefined;
    out.push({
      nome, marca, preco: usFloat(m[1]), moeda: "USD",
      url: base + href, mercado: "US",
      fonte: "perfumecom", fonteLabel: "Perfume.com (US)", imagem: img,
      genero,
    });
  });
  return out;
}

/** Página de produto do Perfume.com → preço exato, tamanho, notas, imagem. */
export async function detalhesPerfumeCom(url: string): Promise<Achado | null> {
  const html = await fetchHtml(url);
  if (!html) return null;
  const $ = cheerio.load(html);
  const h1 = $("h1").first().text().replace(/\s+(Perfume|Cologne|by .*)$/i, "").trim();
  if (!h1) return null;
  const texto = $("body").text();
  const linhas = texto.split("\n").map((l) => l.trim()).filter(Boolean);

  const precos: Array<[number, number | undefined, boolean]> = [];
  let mlAtual: number | undefined;
  let ehFrasco = false;
  for (const linha of linhas) {
    const mOz = RE_OZ.exec(linha);
    if (mOz) {
      mlAtual = ozParaMl(parseFloat(mOz[1]));
      ehFrasco = !/\b(Body|Travel|Deodorant|Lotion|Gel|Mini|Sample)\b/i.test(linha);
    }
    const mP = RE_PRECO_US.exec(linha);
    if (mP) {
      const v = usFloat(mP[1]);
      if (v >= 3 && v <= 2000) precos.push([v, mlAtual, ehFrasco]);
    }
  }
  if (!precos.length) {
    for (const m of html.matchAll(/"(?:price|salePrice|listPrice)"\s*:\s*"?([\d,]+\.\d{2})/g)) {
      const v = usFloat(m[1]);
      if (v >= 3 && v <= 2000) precos.push([v, undefined, true]);
    }
  }
  if (!precos.length) return null;
  const cheios = precos.filter((p) => p[2] && p[1] && p[1] >= 90);
  const frascos = precos.filter((p) => p[2]);
  const [preco, ml] = (cheios.length ? cheios : frascos.length ? frascos : precos).sort(
    (a, b) => a[0] - b[0]
  )[0];

  const notas = new RegExp(
    "Top Notes?:\\s*([\\s\\S]+?)\\s*(?:Heart|Middle) Notes?:\\s*([\\s\\S]+?)\\s*Base Notes?:\\s*([\\s\\S]+?)(?:\\n|$)",
    "i"
  ).exec(texto);
  const splitNotas = (s: string) =>
    s.split(/,| and /).map((n) => n.trim().replace(/\.$/, "")).filter(Boolean)
      .map((n) => n.charAt(0).toUpperCase() + n.slice(1));
  const { marca, nome } = separarMarca(h1);
  const mConc = /\b(Eau De Parfum|Eau De Toilette|Parfum|Cologne|EDP|EDT)\b/i.exec(texto);
  const genero = /Unisex/i.test(texto)
    ? "Compartilhável"
    : /Women'?s/i.test(texto)
      ? "Feminino"
      : /Men'?s/i.test(texto)
        ? "Masculino"
        : undefined;
  return {
    nome, marca, preco, moeda: "USD", url, mercado: "US",
    fonte: "perfumecom", fonteLabel: "Perfume.com (US)",
    tamanhoMl: ml,
    concentracao: mConc
      ? mConc[1].replace(/EDP/i, "Eau de Parfum").replace(/EDT/i, "Eau de Toilette")
      : undefined,
    genero,
    imagem: $('meta[property="og:image"]').attr("content") || undefined,
    piramide: notas
      ? { topo: splitNotas(notas[1]), coracao: splitNotas(notas[2]), fundo: splitNotas(notas[3]) }
      : undefined,
  };
}

/** Todas as fontes em PARALELO — o tempo total é o da fonte mais lenta. */
export async function buscarTodasFontes(query: string): Promise<Achado[]> {
  const resultados = await Promise.allSettled([
    buscarComprasParaguai(query),
    buscarPerfumeCom(query),
  ]);
  const achados = resultados.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  // relevância: pelo menos 1 token da busca no alvo
  const tokens = slugify(query).split("-").filter((t) => t.length >= 3);
  return achados.filter((a) => {
    if (a.preco <= 0) return false;
    if (!tokens.length) return true;
    const alvo = slugify(`${a.marca} ${a.nome}`);
    return tokens.some((t) => alvo.includes(t));
  });
}
