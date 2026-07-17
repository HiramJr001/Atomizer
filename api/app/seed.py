"""Seed do banco com os mesmos 5 perfumes mockados do frontend.

Uso: python -m app.seed
Gera também ~365 dias de histórico sintético (mesmo gerador determinístico
do frontend) para o veredito ter base de cálculo até a coleta real acumular.
"""
import math
from datetime import datetime, timedelta, timezone

from .config import settings
from .db import SessionLocal, init_db
from .models import Listing, Perfume, PriceHistory

USD = settings.usd_brl


def _seeded(seed: int):
    s = seed

    def rnd():
        nonlocal s
        s = (s * 16807) % 2147483647
        return (s - 1) / 2147483646

    return rnd


def _history(seed: int, media: float, vol: float, tend: float, minima=None):
    rnd = _seeded(seed)
    pts = []
    d = 365
    while d >= 0:
        drift = tend * ((365 - d) / 365)
        wave = math.sin(d / 31) * vol * 0.5
        noise = (rnd() - 0.5) * 2 * vol
        preco = media + drift + wave + noise
        if minima and abs(d - minima[0]) <= 4:
            preco = minima[1]
        pts.append((d, round(preco)))
        d -= 3
    return pts


SEED = [
    dict(
        slug="dior-sauvage-edt", nome="Sauvage", marca="Dior", ano=2015,
        perfumista="François Demachy", genero="Masculino", conc="Eau de Toilette", ml=100,
        piramide={"topo": ["Bergamota da Calábria", "Pimenta"],
                  "coracao": ["Pimenta de Sichuan", "Lavanda", "Gerânio", "Elemi"],
                  "fundo": ["Ambroxan", "Cedro", "Ládano"]},
        aliases=["savage", "sauvage dior", "dior savage", "sovage"],
        listings=[("comprasparaguai", "Compras Paraguai", "PY", 92, "USD"),
                  ("perfow", "Perfow (BR)", "BR", 579, "BRL"),
                  ("scentprice", "ScentPrice (US)", "US", 98, "USD")],
        hist=(11, 505, 28, 20, None),
    ),
    dict(
        slug="bleu-de-chanel-edp", nome="Bleu de Chanel", marca="Chanel", ano=2014,
        perfumista="Jacques Polge", genero="Masculino", conc="Eau de Parfum", ml=100,
        piramide={"topo": ["Limão", "Bergamota", "Hortelã", "Pimenta Rosa"],
                  "coracao": ["Gengibre", "Noz-moscada", "Jasmim", "Melão"],
                  "fundo": ["Incenso", "Sândalo", "Cedro", "Âmbar"]},
        aliases=["blue de chanel", "bleu chanel", "blue chanel", "bdc"],
        listings=[("comprasparaguai", "Compras Paraguai", "PY", 105, "USD"),
                  ("perfow", "Perfow (BR)", "BR", 799, "BRL"),
                  ("scentprice", "ScentPrice (US)", "US", 118, "USD")],
        hist=(22, 690, 35, 15, None),
    ),
    dict(
        slug="baccarat-rouge-540", nome="Baccarat Rouge 540",
        marca="Maison Francis Kurkdjian", ano=2015,
        perfumista="Francis Kurkdjian", genero="Compartilhável", conc="Eau de Parfum", ml=70,
        piramide={"topo": ["Açafrão", "Jasmim"],
                  "coracao": ["Madeira Âmbar", "Âmbar Cinzento"],
                  "fundo": ["Resina de Abeto", "Cedro"]},
        aliases=["br540", "bacarat rouge", "baccarat 540", "mfk 540", "bacará"],
        listings=[("comprasparaguai", "Compras Paraguai", "PY", 298, "USD"),
                  ("belezanaweb", "Beleza na Web", "BR", 2190, "BRL"),
                  ("fragrancenet", "FragranceNet (US)", "US", 315, "USD")],
        hist=(33, 1430, 60, -40, (210, 1289)),
    ),
    dict(
        slug="lattafa-asad", nome="Asad", marca="Lattafa", ano=2021,
        perfumista="Não divulgado", genero="Masculino", conc="Eau de Parfum", ml=100,
        piramide={"topo": ["Pimenta Preta", "Abacaxi", "Bergamota"],
                  "coracao": ["Café", "Lavanda", "Íris"],
                  "fundo": ["Baunilha", "Âmbar", "Patchouli", "Benjoim"]},
        aliases=["assad", "latafa asad", "asad lattafa", "azad"],
        listings=[("comprasparaguai", "Compras Paraguai", "PY", 22, "USD"),
                  ("amobeleza", "Amo Beleza", "BR", 189, "BRL"),
                  ("fragrancex", "FragranceX (US)", "US", 31, "USD")],
        hist=(44, 152, 12, 8, None),
    ),
    dict(
        slug="carolina-herrera-good-girl", nome="Good Girl",
        marca="Carolina Herrera", ano=2016,
        perfumista="Louise Turner & Quentin Bisch", genero="Feminino",
        conc="Eau de Parfum", ml=80,
        piramide={"topo": ["Amêndoa", "Café", "Bergamota", "Limão"],
                  "coracao": ["Tuberosa", "Jasmim Sambac", "Flor de Laranjeira", "Íris"],
                  "fundo": ["Fava Tonka", "Cacau", "Sândalo", "Âmbar"]},
        aliases=["goodgirl", "good girl ch", "carolina herrera gg", "sapatinho"],
        listings=[("comprasparaguai", "Compras Paraguai", "PY", 78, "USD"),
                  ("epocacosmeticos", "Época Cosméticos", "BR", 549, "BRL"),
                  ("scentprice", "ScentPrice (US)", "US", 89, "USD")],
        hist=(55, 440, 22, 10, None),
    ),
]


def run() -> None:
    init_db()
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        if db.query(Perfume).count() > 0:
            print("banco já populado — nada a fazer")
            return
        for item in SEED:
            p = Perfume(
                slug=item["slug"], nome=item["nome"], marca=item["marca"],
                ano_lancamento=item["ano"], perfumista=item["perfumista"],
                genero=item["genero"], concentracao=item["conc"],
                tamanho_ml=item["ml"], piramide=item["piramide"],
                aliases=item["aliases"],
            )
            db.add(p)
            db.flush()
            for fonte, label, mercado, preco, moeda in item["listings"]:
                brl = preco * USD if moeda == "USD" else preco
                db.add(Listing(
                    perfume_id=p.id, fonte=fonte, fonte_label=label,
                    mercado=mercado, preco_atual=preco, moeda=moeda,
                    preco_convertido_brl=round(brl),
                    url_produto=f"https://example.com/{fonte}/{p.slug}",
                ))
            seed, media, vol, tend, minima = item["hist"]
            for d, preco in _history(seed, media, vol, tend, minima):
                db.add(PriceHistory(
                    perfume_id=p.id, fonte="agregado", preco_brl=preco,
                    coletado_em=now - timedelta(days=d),
                ))
        db.commit()
        print(f"seed ok: {len(SEED)} perfumes")
        from .search import sync_index

        if sync_index(db):
            print("índice meilisearch sincronizado")
        else:
            print("meilisearch off — busca usará fallback")


if __name__ == "__main__":
    run()
