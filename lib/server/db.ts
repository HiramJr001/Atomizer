/** Armazenamento embutido em JS puro — arquivo JSON com escrita atômica.
 *  Zero dependências nativas, zero compilação, roda em qualquer máquina.
 *  Escala tranquila para milhares de perfumes (carrega 1x em memória). */
import fs from "fs";
import path from "path";

export interface ListingReg {
  fonte: string;
  fonteLabel: string;
  mercado: "PY" | "US" | "BR";
  precoAtual: number;
  moeda: "USD" | "BRL";
  precoBrl: number;
  url: string;
  disponivel: boolean;
  atualizadoEm: string;
}

export interface PerfumeReg {
  slug: string;
  nome: string;
  marca: string;
  concentracao?: string;
  tamanhoMl?: number;
  genero?: string;
  imagem?: string;
  descricao?: string;
  piramide?: { topo: string[]; coracao: string[]; fundo: string[] };
  aliases: string[];
  criadoEm: string;
  listings: ListingReg[];
  /** menor preço BRL por dia: { "2026-07-17": 102 } */
  historico: Record<string, number>;
}

interface Banco {
  versao: 1;
  perfumes: Record<string, PerfumeReg>; // por slug
}

export const USD_BRL = 5.42; // cotação fallback

const ARQUIVO = path.join(process.cwd(), "data", "atomizer.json");

let _banco: Banco | null = null;
let _salvarAgendado = false;

export function banco(): Banco {
  if (_banco) return _banco;
  try {
    _banco = JSON.parse(fs.readFileSync(ARQUIVO, "utf-8")) as Banco;
  } catch {
    _banco = { versao: 1, perfumes: {} };
  }
  return _banco;
}

/** grava com debounce + escrita atômica (tmp → rename) */
export function persistir(): void {
  if (_salvarAgendado) return;
  _salvarAgendado = true;
  setTimeout(() => {
    _salvarAgendado = false;
    try {
      fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
      const tmp = `${ARQUIVO}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(banco()));
      fs.renameSync(tmp, ARQUIVO);
    } catch (e) {
      console.warn("[db] falha ao persistir:", e);
    }
  }, 300);
}

export function hoje(): string {
  return new Date().toISOString().slice(0, 10);
}
