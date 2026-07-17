/** Descoberta: fluxo progressivo.
 *  - descobrirRapido: só a fonte veloz (CP) → salva → página abre na hora
 *  - scanProfundo:    todas as fontes + complemento US + ficha completa
 *  - descobrir:       varredura completa (usada pelo autopilot)
 */
import { slugify } from "./brands";
import {
  buscarTodasFontes,
  buscarComprasParaguai,
  buscarPerfumeCom,
  detalhesPerfumeCom,
  type Achado,
} from "./scrapers";
import { perfumePorSlug, salvarGrupo } from "./store";
import type { Perfume } from "@/lib/types";

const chaveNome = (a: Achado) => `${slugify(a.marca)}|${slugify(a.nome)}`;

function filtrarRelevantes(achados: Achado[], query: string): Achado[] {
  const tokens = slugify(query).split("-").filter((t) => t.length >= 3);
  return achados.filter((a) => {
    if (a.preco <= 0) return false;
    if (!tokens.length) return true;
    const alvo = slugify(`${a.marca} ${a.nome}`);
    return tokens.some((t) => alvo.includes(t));
  });
}

/** agrupa por marca+nome; tamanho separa variantes; achado sem tamanho
 *  (ex.: card do Perfume.com) é fundido na variante mais popular */
function agrupar(achados: Achado[]): Achado[][] {
  const porNome = new Map<string, Map<number, Achado[]>>();
  const semTamanho = new Map<string, Achado[]>();
  for (const a of achados) {
    const k = chaveNome(a);
    if (a.tamanhoMl) {
      if (!porNome.has(k)) porNome.set(k, new Map());
      const ml = porNome.get(k)!;
      ml.set(a.tamanhoMl, [...(ml.get(a.tamanhoMl) ?? []), a]);
    } else {
      semTamanho.set(k, [...(semTamanho.get(k) ?? []), a]);
    }
  }
  for (const [k, soltos] of semTamanho) {
    const ml = porNome.get(k);
    if (ml && ml.size) {
      const alvo = [...ml.entries()].sort(
        (a, b) => b[1].length - a[1].length || (b[0] === 100 ? 1 : -1)
      )[0][1];
      alvo.push(...soltos);
    } else {
      porNome.set(k, new Map([[0, soltos]]));
    }
  }
  return [...porNome.values()]
    .flatMap((ml) => [...ml.values()])
    .sort((a, b) => b.length - a.length);
}

/** complemento US (marca canônica) + ficha da página de produto */
async function completarGrupo(grupo: Achado[]): Promise<void> {
  const ref = grupo[0];
  if (!grupo.some((g) => g.mercado === "US")) {
    try {
      const us = await buscarPerfumeCom(`${ref.marca} ${ref.nome}`);
      const melhor =
        us.find((u) => slugify(u.nome) === slugify(ref.nome)) ?? us[0];
      if (melhor) grupo.push(melhor);
    } catch {
      /* fonte US fora do ar */
    }
  }
  const us = grupo.find((g) => g.mercado === "US");
  if (us && !us.piramide) {
    try {
      const det = await detalhesPerfumeCom(us.url);
      if (det) {
        us.piramide = det.piramide;
        us.descricao = det.descricao ?? us.descricao;
        us.genero = det.genero ?? us.genero;
        us.concentracao = det.concentracao ?? us.concentracao;
        us.preco = det.preco || us.preco;
        us.tamanhoMl = det.tamanhoMl ?? us.tamanhoMl;
        us.imagem = us.imagem ?? det.imagem;
      }
    } catch {
      /* ficha fica para o próximo scan */
    }
  }
}

/* ------------------------------------------------------------------ */

export async function descobrirRapido(query: string, maxPerfumes = 4): Promise<Perfume[]> {
  let achados: Achado[] = [];
  try {
    achados = filtrarRelevantes(await buscarComprasParaguai(query), query);
  } catch {
    achados = [];
  }
  if (!achados.length) return descobrir(query, maxPerfumes); // CP vazio → completa
  const grupos = agrupar(achados).slice(0, maxPerfumes);
  const slugs = grupos.map((g) => salvarGrupo(g, query));
  return slugs.map((s) => perfumePorSlug(s)).filter((p): p is Perfume => p !== null);
}

export async function scanProfundo(slug: string): Promise<Perfume | null> {
  const p = perfumePorSlug(slug);
  if (!p) return null;
  let achados: Achado[] = [];
  try {
    achados = filtrarRelevantes(
      await buscarTodasFontes(`${p.marca} ${p.nome}`),
      `${p.marca} ${p.nome}`
    );
  } catch {
    achados = [];
  }
  const grupos = agrupar(achados);
  const alvo =
    grupos.find(
      (g) =>
        slugify(g[0].marca) === slugify(p.marca) &&
        slugify(g[0].nome) === slugify(p.nome)
    ) ?? (achados.length ? grupos[0] : null);
  if (alvo) {
    await completarGrupo(alvo);
    salvarGrupo(alvo);
  }
  return perfumePorSlug(slug);
}

export async function descobrir(query: string, maxPerfumes = 4): Promise<Perfume[]> {
  const achados = filtrarRelevantes(await buscarTodasFontes(query), query);
  if (!achados.length) return [];
  const grupos = agrupar(achados).slice(0, maxPerfumes);
  await Promise.allSettled(grupos.map((g) => completarGrupo(g)));
  const slugs = grupos.map((grupo) => salvarGrupo(grupo, query));
  return slugs
    .map((s) => perfumePorSlug(s))
    .filter((p): p is Perfume => p !== null);
}
