"""Dicionário de marcas de perfumaria — separa marca de nome com precisão.

O problema que isto resolve: "Hugo Boss Femme" cortado em marca="Hugo",
nome="Boss Femme". Aqui o match é guloso contra marcas REAIS (mais longa
primeiro); só se nenhuma casar cai no fallback de 1 palavra.
"""
import re
import unicodedata

MARCAS = [
    # designers ocidentais
    "Acqua di Parma", "Antonio Banderas", "Azzaro", "Bulgari", "Bvlgari",
    "Burberry", "Cacharel", "Calvin Klein", "Carolina Herrera", "Cartier",
    "Chanel", "Chloe", "Christian Dior", "Coach", "Creed", "Davidoff",
    "Diesel", "Dior", "Dolce & Gabbana", "Dolce Gabbana", "Elizabeth Arden",
    "Escada", "Ferrari", "Franck Olivier", "Gres", "Giorgio Armani",
    "Givenchy", "Gucci", "Guerlain", "Guy Laroche", "Hermes", "Hugo Boss",
    "Issey Miyake", "Jaguar", "Jean Paul Gaultier", "Jimmy Choo",
    "Jo Malone", "Kenzo", "Lacoste", "Lancome", "Lanvin", "Loewe",
    "Maison Francis Kurkdjian", "Mercedes Benz", "Michael Kors", "Montblanc",
    "Moschino", "Mugler", "Narciso Rodriguez", "Nina Ricci", "Paco Rabanne",
    "Parfums de Marly", "Prada", "Ralph Lauren", "Roberto Cavalli",
    "Salvatore Ferragamo", "Shakira", "Thierry Mugler", "Tom Ford",
    "Tommy Hilfiger", "Valentino", "Van Cleef & Arpels", "Versace",
    "Victoria's Secret", "Victorias Secret", "Viktor & Rolf",
    "Yves Saint Laurent", "Xerjoff", "Initio", "Amouage", "Byredo",
    "Le Labo", "Serge Lutens", "Penhaligon's", "Trussardi", "Zegna",
    "Ermenegildo Zegna", "Boucheron", "Rochas", "Repetto", "Lattafa Pride",
    # árabes / orientais
    "Lattafa", "Armaf", "Al Haramain", "Al Wataniah", "Afnan", "Rasasi",
    "Swiss Arabian", "Ajmal", "Zimaya", "Maison Alhambra", "Paris Corner",
    "French Avenue", "Fragrance World", "Khadlaj", "Orientica", "Asdaaf",
    "Ard Al Zaafaran", "My Perfumes", "Emper", "Le Falcone", "Gulf Orchid",
    # celebridades / diversos
    "Ariana Grande", "Billie Eilish", "Britney Spears", "Jennifer Lopez",
    "Katy Perry", "Rihanna", "Sean John", "Adolfo Dominguez", "Benetton",
    "Ted Lapidus", "Pierre Cardin", "Paris Hilton", "La Rive", "Natura",
    "O Boticario", "Eudora", "Granado", "Phebo",
]


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9']+", " ", s).strip()


# mais longas primeiro para o match guloso; pré-normalizadas
_MARCAS_NORM = sorted(
    ((_norm(m), m) for m in MARCAS), key=lambda x: -len(x[0])
)


def separar_marca(texto: str) -> tuple[str, str]:
    """'Hugo Boss Boss Bottled Infinite' → ('Hugo Boss', 'Boss Bottled Infinite').

    Retorna (marca, nome). Se nenhuma marca conhecida casar, usa a
    primeira palavra como marca (comportamento antigo, último recurso)."""
    t_norm = _norm(texto)
    for m_norm, m_original in _MARCAS_NORM:
        if t_norm == m_norm or t_norm.startswith(m_norm + " "):
            resto = texto.strip()[len(m_norm):].strip(" -–") if len(t_norm) > len(m_norm) else ""
            # recorta o resto respeitando o texto original (case/acentos)
            palavras_marca = len(m_norm.split())
            partes = texto.split()
            marca = " ".join(partes[:palavras_marca])
            nome = " ".join(partes[palavras_marca:]).strip(" -–")
            return m_original, (nome or m_original)
    partes = texto.split()
    marca = partes[0] if partes else ""
    nome = " ".join(partes[1:]).strip(" -–")
    return marca, (nome or marca)
