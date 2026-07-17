/** Dicionário de marcas reais — separa marca de nome com match guloso. */

const MARCAS = [
  "Acqua di Parma", "Antonio Banderas", "Azzaro", "Bulgari", "Bvlgari",
  "Burberry", "Cacharel", "Calvin Klein", "Carolina Herrera", "Cartier",
  "Chanel", "Chloe", "Christian Dior", "Coach", "Creed", "Davidoff",
  "Diesel", "Dior", "Dolce & Gabbana", "Dolce Gabbana", "Elizabeth Arden",
  "Elizabeth Taylor", "Escada", "Ferrari", "Franck Olivier", "Giorgio Armani",
  "Givenchy", "Gucci", "Guerlain", "Guy Laroche", "Hermes", "Hugo Boss",
  "Issey Miyake", "Jaguar", "Jean Paul Gaultier", "Jimmy Choo", "Jo Malone",
  "Kenzo", "Lacoste", "Lancome", "Lanvin", "Loewe",
  "Maison Francis Kurkdjian", "Mercedes Benz", "Michael Kors", "Montblanc",
  "Mont Blanc", "Moschino", "Mugler", "Narciso Rodriguez", "Nina Ricci",
  "Paco Rabanne", "Parfums de Marly", "Prada", "Ralph Lauren",
  "Roberto Cavalli", "Salvatore Ferragamo", "Shakira", "Thierry Mugler",
  "Tom Ford", "Tommy Hilfiger", "Valentino", "Van Cleef & Arpels", "Versace",
  "Victoria's Secret", "Victorias Secret", "Viktor & Rolf",
  "Yves Saint Laurent", "Xerjoff", "Initio", "Amouage", "Byredo", "Le Labo",
  "Serge Lutens", "Penhaligon's", "Trussardi", "Ermenegildo Zegna", "Zegna",
  "Boucheron", "Rochas", "Estee Lauder", "Juicy Couture", "Clinique", "Joop",
  // árabes / orientais
  "Lattafa Pride", "Lattafa", "Armaf", "Al Haramain", "Al Wataniah", "Afnan",
  "Rasasi", "Swiss Arabian", "Ajmal", "Zimaya", "Maison Alhambra",
  "Paris Corner", "French Avenue", "Fragrance World", "Khadlaj", "Orientica",
  "Asdaaf", "Ard Al Zaafaran", "My Perfumes", "Emper", "Le Falcone",
  "Gulf Orchid",
  // celebridades / diversos
  "Ariana Grande", "Billie Eilish", "Britney Spears", "Jennifer Lopez",
  "Katy Perry", "Rihanna", "Sean John", "Adolfo Dominguez", "Benetton",
  "Ted Lapidus", "Pierre Cardin", "Paris Hilton", "La Rive", "Natura",
  "O Boticario", "Eudora", "Granado", "Phebo",
];

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();
}

const MARCAS_NORM = MARCAS.map((m) => ({ n: norm(m), original: m })).sort(
  (a, b) => b.n.length - a.n.length
);

export function separarMarca(texto: string): { marca: string; nome: string } {
  const t = texto.replace(/\s+/g, " ").trim();
  const tNorm = norm(t);
  for (const { n, original } of MARCAS_NORM) {
    if (tNorm === n || tNorm.startsWith(n + " ")) {
      const palavras = n.split(" ").length;
      const partes = t.split(" ");
      const marca = partes.slice(0, palavras).join(" ");
      const nome = partes.slice(palavras).join(" ").replace(/^[-–\s]+|[-–\s]+$/g, "");
      return { marca: original, nome: nome || original };
    }
  }
  const partes = t.split(" ");
  const marca = partes[0] ?? "";
  const nome = partes.slice(1).join(" ") || marca;
  return { marca, nome };
}

export function slugify(s: string): string {
  return norm(s).replace(/'/g, "").replace(/\s+/g, "-");
}
