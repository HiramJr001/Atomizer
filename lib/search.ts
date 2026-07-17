import { PERFUMES } from "./data";
import type { Perfume } from "./types";

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

/** menor distância do query contra qualquer token/frase candidata */
function score(query: string, candidates: string[]): number {
  let best = Infinity;
  for (const c of candidates) {
    const nc = normalize(c);
    if (!nc) continue;
    // match de substring conta como quase perfeito
    if (nc.includes(query) || query.includes(nc)) {
      best = Math.min(best, 0.2);
      continue;
    }
    // distância normalizada pelo tamanho
    const d = levenshtein(query, nc) / Math.max(query.length, nc.length);
    best = Math.min(best, d);
    // também compara contra tokens individuais
    for (const tok of nc.split(/\s+/)) {
      const dt = levenshtein(query, tok) / Math.max(query.length, tok.length);
      best = Math.min(best, dt + 0.05);
    }
  }
  return best;
}

export interface SearchHit {
  perfume: Perfume;
  score: number;
}

/** Busca fuzzy: tolera erro de digitação, plural/singular, abreviação de marca. */
export function searchPerfumes(rawQuery: string, limit = 6): SearchHit[] {
  const query = normalize(rawQuery).replace(/s\b/g, ""); // singulariza grosseiramente
  if (!query) return [];

  const hits: SearchHit[] = PERFUMES.map((p) => {
    const candidates = [
      p.nome,
      p.marca,
      `${p.marca} ${p.nome}`,
      `${p.nome} ${p.marca}`,
      ...p.aliases,
      ...p.piramide.topo,
      ...p.piramide.coracao,
      ...p.piramide.fundo,
      p.perfumista,
    ];
    return { perfume: p, score: score(query, candidates) };
  });

  return hits
    .filter((h) => h.score <= 0.45)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit);
}
