import type { Perfume, PricePoint } from "./types";

/** cotação mockada do dia */
export const USD_BRL = 5.42;

/** gerador determinístico (mesmo resultado no servidor e no cliente) */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** série de ~365 dias em torno de uma média, com tendência e ruído */
function makeHistory(
  seed: number,
  media: number,
  volatilidade: number,
  tendencia: number, // >0 = preço subindo com o tempo
  minimaEm?: { dia: number; valor: number }
): PricePoint[] {
  const rnd = seeded(seed);
  const pts: PricePoint[] = [];
  for (let d = 365; d >= 0; d -= 3) {
    const drift = tendencia * ((365 - d) / 365);
    const wave = Math.sin(d / 31) * volatilidade * 0.5;
    const noise = (rnd() - 0.5) * 2 * volatilidade;
    let preco = media + drift + wave + noise;
    if (minimaEm && Math.abs(d - minimaEm.dia) <= 4) preco = minimaEm.valor;
    pts.push({ d, preco: Math.round(preco) });
  }
  return pts;
}

export const PERFUMES: Perfume[] = [
  {
    id: "1",
    slug: "dior-sauvage-edt",
    nome: "Sauvage",
    marca: "Dior",
    anoLancamento: 2015,
    perfumista: "François Demachy",
    genero: "Masculino",
    concentracao: "Eau de Toilette",
    tamanhoMl: 100,
    descricao:
      "Frescor radical de bergamota da Calábria sobre um fundo mineral de ambroxan. O masculino mais vendido do mundo — abrasivo, limpo, inconfundível a metros de distância.",
    historia:
      "Lançado em 2015 sob a direção de François Demachy, inspirado no deserto ao anoitecer. Virou fenômeno comercial com a campanha estrelada por Johnny Depp e redefiniu o que o mercado entende por 'perfume masculino moderno'. Fontes enciclopédicas: Fragrantica, Basenotes.",
    imagem:
      "https://images.unsplash.com/photo-1523293182086-7651a899d37f?w=800&q=80",
    piramide: {
      topo: ["Bergamota da Calábria", "Pimenta"],
      coracao: ["Pimenta de Sichuan", "Lavanda", "Gerânio", "Elemi"],
      fundo: ["Ambroxan", "Cedro", "Ládano"],
    },
    aliases: ["savage", "sauvage dior", "dior savage", "sovage"],
    listings: [
      {
        fonte: "comprasparaguai",
        fonteLabel: "Compras Paraguai",
        mercado: "PY",
        precoAtual: 92,
        moeda: "USD",
        precoConvertidoBRL: Math.round(92 * USD_BRL),
        urlProduto:
          "https://www.comprasparaguai.com.br/perfume-dior-sauvage-edt-100ml_1234/",
        disponivel: true,
      },
      {
        fonte: "perfow",
        fonteLabel: "Perfow (BR)",
        mercado: "BR",
        precoAtual: 579,
        moeda: "BRL",
        precoConvertidoBRL: 579,
        urlProduto: "https://www.perfow.com.br/",
        disponivel: true,
      },
      {
        fonte: "scentprice",
        fonteLabel: "ScentPrice (US)",
        mercado: "US",
        precoAtual: 98,
        moeda: "USD",
        precoConvertidoBRL: Math.round(98 * USD_BRL),
        urlProduto: "https://scentprice.com/",
        disponivel: true,
      },
    ],
    historico: makeHistory(11, 505, 28, 20),
  },
  {
    id: "2",
    slug: "bleu-de-chanel-edp",
    nome: "Bleu de Chanel",
    marca: "Chanel",
    anoLancamento: 2014,
    perfumista: "Jacques Polge",
    genero: "Masculino",
    concentracao: "Eau de Parfum",
    tamanhoMl: 100,
    descricao:
      "O aromático-amadeirado de escritório definitivo: cítricos secos, incenso e sândalo em equilíbrio cirúrgico. Elegância que não pede atenção — e por isso a recebe.",
    historia:
      "A versão EDP de 2014 aprofundou o EDT de 2010 com mais âmbar e sândalo, assinada por Jacques Polge pouco antes de passar o posto ao filho, Olivier. É citado em toda lista de 'fragrâncias mais seguras para agradar' já publicada. Fontes: Fragrantica, Parfumo.",
    imagem:
      "https://images.unsplash.com/photo-1547887538-e3a2f32cb1cc?w=800&q=80",
    piramide: {
      topo: ["Limão", "Bergamota", "Hortelã", "Pimenta Rosa"],
      coracao: ["Gengibre", "Noz-moscada", "Jasmim", "Melão"],
      fundo: ["Incenso", "Sândalo", "Cedro", "Âmbar"],
    },
    aliases: ["blue de chanel", "bleu chanel", "blue chanel", "bdc"],
    listings: [
      {
        fonte: "comprasparaguai",
        fonteLabel: "Compras Paraguai",
        mercado: "PY",
        precoAtual: 105,
        moeda: "USD",
        precoConvertidoBRL: Math.round(105 * USD_BRL),
        urlProduto:
          "https://www.comprasparaguai.com.br/perfume-chanel-bleu-de-chanel-edp-100ml_5678/",
        disponivel: true,
      },
      {
        fonte: "perfow",
        fonteLabel: "Perfow (BR)",
        mercado: "BR",
        precoAtual: 799,
        moeda: "BRL",
        precoConvertidoBRL: 799,
        urlProduto: "https://www.perfow.com.br/",
        disponivel: true,
      },
      {
        fonte: "scentprice",
        fonteLabel: "ScentPrice (US)",
        mercado: "US",
        precoAtual: 118,
        moeda: "USD",
        precoConvertidoBRL: Math.round(118 * USD_BRL),
        urlProduto: "https://scentprice.com/",
        disponivel: true,
      },
    ],
    // média ~690, preço mínimo atual ≈ 569 → COMPRAR AGORA
    historico: makeHistory(22, 690, 35, 15),
  },
  {
    id: "3",
    slug: "baccarat-rouge-540",
    nome: "Baccarat Rouge 540",
    marca: "Maison Francis Kurkdjian",
    anoLancamento: 2015,
    perfumista: "Francis Kurkdjian",
    genero: "Compartilhável",
    concentracao: "Eau de Parfum",
    tamanhoMl: 70,
    descricao:
      "Açafrão, jasmim e madeira âmbar num acorde cristalino que parece flutuar acima da pele. O perfume mais imitado da década — doce, mineral e estranhamente viciante.",
    historia:
      "Criado em 2015 para os 250 anos da cristalería Baccarat — o nome vem da temperatura (540°C) em que o cristal ganha o tom rubi. De edição comemorativa virou fenômeno cultural e o nicho mais vendido do mundo. Fontes: Fragrantica, Basenotes.",
    imagem:
      "https://images.unsplash.com/photo-1594035910387-fea47794261f?w=800&q=80",
    piramide: {
      topo: ["Açafrão", "Jasmim"],
      coracao: ["Madeira Âmbar", "Âmbar Cinzento"],
      fundo: ["Resina de Abeto", "Cedro"],
    },
    aliases: ["br540", "bacarat rouge", "baccarat 540", "mfk 540", "bacará"],
    listings: [
      {
        fonte: "comprasparaguai",
        fonteLabel: "Compras Paraguai",
        mercado: "PY",
        precoAtual: 298,
        moeda: "USD",
        precoConvertidoBRL: Math.round(298 * USD_BRL),
        urlProduto:
          "https://www.comprasparaguai.com.br/perfume-mfk-baccarat-rouge-540-edp-70ml_9012/",
        disponivel: true,
      },
      {
        fonte: "belezanaweb",
        fonteLabel: "Beleza na Web",
        mercado: "BR",
        precoAtual: 2190,
        moeda: "BRL",
        precoConvertidoBRL: 2190,
        urlProduto: "https://www.belezanaweb.com.br/",
        disponivel: true,
      },
      {
        fonte: "fragrancenet",
        fonteLabel: "FragranceNet (US)",
        mercado: "US",
        precoAtual: 315,
        moeda: "USD",
        precoConvertidoBRL: Math.round(315 * USD_BRL),
        urlProduto: "https://www.fragrancenet.com/",
        disponivel: true,
      },
    ],
    // média ~1430, mínimo atual ≈ 1615 → ACIMA DA MÉDIA (mesmo sendo o mais barato hoje)
    historico: makeHistory(33, 1430, 60, -40, { dia: 210, valor: 1289 }),
  },
  {
    id: "4",
    slug: "lattafa-asad",
    nome: "Asad",
    marca: "Lattafa",
    anoLancamento: 2021,
    perfumista: "Não divulgado",
    genero: "Masculino",
    concentracao: "Eau de Parfum",
    tamanhoMl: 100,
    descricao:
      "Pimenta preta, café e baunilha escura — a resposta árabe ao Dior Sauvage Elixir por um décimo do preço. Performance de projeção que envergonha designers europeus.",
    historia:
      "Lançado em 2021 pela Lattafa (Emirados Árabes), 'Asad' significa leão em árabe. É o carro-chefe da invasão dos perfumes árabes no mercado brasileiro via Paraguai — frequentemente esgotado nas lojas de Ciudad del Este. Fontes: Fragrantica, r/fragrance.",
    imagem:
      "https://images.unsplash.com/photo-1585386959984-a4155224a1ad?w=800&q=80",
    piramide: {
      topo: ["Pimenta Preta", "Abacaxi", "Bergamota"],
      coracao: ["Café", "Lavanda", "Íris"],
      fundo: ["Baunilha", "Âmbar", "Patchouli", "Benjoim"],
    },
    aliases: ["assad", "latafa asad", "asad lattafa", "azad"],
    listings: [
      {
        fonte: "comprasparaguai",
        fonteLabel: "Compras Paraguai",
        mercado: "PY",
        precoAtual: 22,
        moeda: "USD",
        precoConvertidoBRL: Math.round(22 * USD_BRL),
        urlProduto:
          "https://www.comprasparaguai.com.br/perfume-lattafa-asad-edp-100ml_3456/",
        disponivel: true,
      },
      {
        fonte: "amobeleza",
        fonteLabel: "Amo Beleza",
        mercado: "BR",
        precoAtual: 189,
        moeda: "BRL",
        precoConvertidoBRL: 189,
        urlProduto: "https://www.amobeleza.com.br/",
        disponivel: true,
      },
      {
        fonte: "fragrancex",
        fonteLabel: "FragranceX (US)",
        mercado: "US",
        precoAtual: 31,
        moeda: "USD",
        precoConvertidoBRL: Math.round(31 * USD_BRL),
        urlProduto: "https://www.fragrancex.com/",
        disponivel: true,
      },
    ],
    // média ~152, mínimo atual ≈ 119 → mínima histórica → COMPRAR AGORA
    historico: makeHistory(44, 152, 12, 8),
  },
  {
    id: "5",
    slug: "carolina-herrera-good-girl",
    nome: "Good Girl",
    marca: "Carolina Herrera",
    anoLancamento: 2016,
    perfumista: "Louise Turner & Quentin Bisch",
    genero: "Feminino",
    concentracao: "Eau de Parfum",
    tamanhoMl: 80,
    descricao:
      "Tuberosa e jasmim luminosos colidindo com cacau e fava tonka escuros — o contraste 'boa menina / má menina' engarrafado num salto agulha azul-noite.",
    historia:
      "Lançado em 2016 com Karlie Kloss como rosto da campanha, o frasco-sapato virou ícone instantâneo de vitrine. É presença fixa no top 5 de femininos mais vendidos no Brasil e nas lojas do Paraguai. Fontes: Fragrantica, Parfumo.",
    imagem:
      "https://images.unsplash.com/photo-1588405748880-12d1d2a59f75?w=800&q=80",
    piramide: {
      topo: ["Amêndoa", "Café", "Bergamota", "Limão"],
      coracao: ["Tuberosa", "Jasmim Sambac", "Flor de Laranjeira", "Íris"],
      fundo: ["Fava Tonka", "Cacau", "Sândalo", "Âmbar"],
    },
    aliases: ["goodgirl", "good girl ch", "carolina herrera gg", "sapatinho"],
    listings: [
      {
        fonte: "comprasparaguai",
        fonteLabel: "Compras Paraguai",
        mercado: "PY",
        precoAtual: 78,
        moeda: "USD",
        precoConvertidoBRL: Math.round(78 * USD_BRL),
        urlProduto:
          "https://www.comprasparaguai.com.br/perfume-carolina-herrera-good-girl-edp-80ml_7890/",
        disponivel: true,
      },
      {
        fonte: "epocacosmeticos",
        fonteLabel: "Época Cosméticos",
        mercado: "BR",
        precoAtual: 549,
        moeda: "BRL",
        precoConvertidoBRL: 549,
        urlProduto: "https://www.epocacosmeticos.com.br/",
        disponivel: true,
      },
      {
        fonte: "scentprice",
        fonteLabel: "ScentPrice (US)",
        mercado: "US",
        precoAtual: 89,
        moeda: "USD",
        precoConvertidoBRL: Math.round(89 * USD_BRL),
        urlProduto: "https://scentprice.com/",
        disponivel: true,
      },
    ],
    // média ~440, mínimo atual ≈ 423 → PREÇO JUSTO
    historico: makeHistory(55, 440, 22, 10),
  },
];

export function getPerfume(slug: string): Perfume | undefined {
  return PERFUMES.find((p) => p.slug === slug);
}
