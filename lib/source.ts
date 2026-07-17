/** Camada de dados das páginas: lê o SQLite embutido DIRETO (sem HTTP).
 *  Banco vazio (primeiros segundos do bootstrap)? Usa os mocks para a
 *  interface nunca aparecer vazia. */
import { PERFUMES, getPerfume as getMock } from "./data";
import type { Perfume } from "./types";

export async function getPerfumes(): Promise<Perfume[]> {
  try {
    const { todosPerfumes } = await import("./server/store");
    const doBanco = todosPerfumes();
    if (doBanco.length) return doBanco;
  } catch {
    /* armazenamento indisponível — segue para os mocks */
  }
  return PERFUMES;
}

export async function getPerfumeBySlug(slug: string): Promise<Perfume | undefined> {
  try {
    const { perfumePorSlug } = await import("./server/store");
    const p = perfumePorSlug(slug);
    if (p) return p;
  } catch {
    /* fallback */
  }
  return getMock(slug);
}
