"""Seed REAL: apaga o catálogo (incluindo os exemplos mockados com
histórico sintético) e redescobre os clássicos ao vivo nas fontes reais —
preços, imagens, ficha e tudo mais vindos dos sites.

Uso:  python -m app.real_seed
      python -m app.real_seed "nome de outro perfume" ...   (lista própria)

O histórico de preço começa do zero (honesto): 1 snapshot por coleta,
engordando a cada ciclo do worker / refresh.
"""
import logging
import sys

from .db import SessionLocal, init_db
from .discovery import descobrir
from .models import Listing, Perfume, PriceHistory

CLASSICOS = [
    "Dior Sauvage",
    "Bleu de Chanel",
    "Baccarat Rouge 540",
    "Lattafa Asad",
    "Carolina Herrera Good Girl",
]


def run(consultas: list[str]) -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    init_db()
    with SessionLocal() as db:
        n_hist = db.query(PriceHistory).delete()
        n_list = db.query(Listing).delete()
        n_perf = db.query(Perfume).delete()
        db.commit()
        print(f"limpo: {n_perf} perfumes, {n_list} listings, {n_hist} snapshots")

        total = 0
        for q in consultas:
            print(f"\n>>> varrendo fontes: {q!r}")
            try:
                novos = descobrir(db, q, max_perfumes=2)
            except Exception as exc:
                print(f"    falhou: {exc}")
                continue
            for p in novos:
                mercados = ", ".join(sorted({l.mercado for l in p.listings}))
                ficha = "ficha ok" if p.piramide else "sem ficha"
                print(f"  + {p.marca} {p.nome} ({p.tamanho_ml}ml) — {mercados} — {ficha}")
                total += 1
        print(f"\nseed real concluído: {total} perfumes com dados vivos")


if __name__ == "__main__":
    consultas = sys.argv[1:] or CLASSICOS
    run(consultas)
