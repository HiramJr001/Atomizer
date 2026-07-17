export type Market = "PY" | "BR" | "US";

export type Verdict =
  | "COMPRAR_AGORA"
  | "PRECO_JUSTO"
  | "ACIMA_DA_MEDIA"
  | "MONITORANDO";

export interface Listing {
  fonte: string;
  fonteLabel: string;
  mercado: Market;
  precoAtual: number; // na moeda de origem
  moeda: "USD" | "BRL";
  precoConvertidoBRL: number;
  urlProduto: string;
  disponivel: boolean;
}

export interface PricePoint {
  /** dias atrás (0 = hoje) */
  d: number;
  /** menor preço entre fontes naquele dia, em BRL */
  preco: number;
}

export interface Perfume {
  id: string;
  slug: string;
  nome: string;
  marca: string;
  anoLancamento: number;
  perfumista: string;
  genero: "Masculino" | "Feminino" | "Compartilhável";
  concentracao: string;
  tamanhoMl: number;
  descricao: string;
  historia: string;
  imagem: string;
  piramide: { topo: string[]; coracao: string[]; fundo: string[] };
  listings: Listing[];
  /** histórico do menor preço diário em BRL, ~365 dias */
  historico: PricePoint[];
  /** termos alternativos para a busca fuzzy */
  aliases: string[];
}

export interface VerdictResult {
  verdict: Verdict;
  precoMinimo: number;
  media90d: number;
  minimaHistorica: number;
  descontoVsMedia: number; // % (negativo = abaixo da média)
  zScore: number;
  fonteMaisBarata: Listing;
  explicacao: string;
}

export interface VaultItem {
  perfumeId: string;
  valorPago: number;
  dataCompra: string;
  tamanhoMl: number;
  quantidade: number;
}
