"""Autopilot — o sistema cuida de si mesmo, sem comandos manuais.

Roda numa thread de fundo iniciada junto com a API:
  1. Banco vazio? Popula sozinho com os clássicos (descoberta ao vivo).
  2. A cada ciclo (padrão 6h): recoleta o preço de todos os listings e
     grava snapshot de histórico.
  3. Entre ciclos, completa pendências: perfumes sem ficha (pirâmide/
     descrição) ou sem fonte US ganham uma nova tentativa, devagar,
     respeitando rate limit e cooldowns anti-bloqueio.
"""
from __future__ import annotations

import logging
import threading
import time

from sqlalchemy import select

from .config import settings
from .db import SessionLocal, init_db
from .models import Listing, Perfume, PriceHistory

logger = logging.getLogger("autopilot")

CLASSICOS = [
    "Dior Sauvage",
    "Bleu de Chanel",
    "Baccarat Rouge 540",
    "Lattafa Asad",
    "Carolina Herrera Good Girl",
]

_started = False


def start_background() -> None:
    """Inicia a thread (idempotente — chamada no lifespan da API)."""
    global _started
    if _started:
        return
    _started = True
    t = threading.Thread(target=_loop, name="atomizer-autopilot", daemon=True)
    t.start()
    logger.info("autopilot iniciado (ciclo de %sh)", settings.scrape_interval_hours)


def _loop() -> None:
    init_db()
    # primeiro ciclo roda já — mas espera a API terminar de subir
    time.sleep(3)
    while True:
        try:
            _um_ciclo()
        except Exception:
            logger.exception("ciclo do autopilot falhou — tentando no próximo")
        time.sleep(settings.scrape_interval_hours * 3600)


def _um_ciclo() -> None:
    from .discovery import descobrir

    with SessionLocal() as db:
        # 1) banco vazio → bootstrap automático
        if db.query(Perfume).count() == 0:
            logger.info("banco vazio — bootstrap automático dos clássicos")
            for q in CLASSICOS:
                try:
                    descobrir(db, q, max_perfumes=1)
                except Exception as exc:
                    logger.warning("bootstrap %r falhou: %s", q, exc)
            return  # próximo ciclo já recoleta

        # 2) recoleta de preços de todos os listings
        atualizados = _recoletar(db)
        logger.info("recoleta: %d listings atualizados", atualizados)

        # 3) pendências de ficha / fonte US (poucos por ciclo, sem rajada)
        completados = _completar_pendencias(db, max_por_ciclo=4)
        if completados:
            logger.info("pendências completadas: %d perfumes", completados)


def _recoletar(db) -> int:
    from .adapters.registry import get_adapter

    atualizados = 0
    listings = db.scalars(select(Listing)).all()
    for listing in listings:
        adapter = get_adapter(listing.fonte)
        if adapter is None:
            continue
        try:
            raw = adapter.fetch_price(listing.url_produto)
        except (PermissionError, ConnectionError):
            continue  # robots ou cooldown — pula, sem insistir
        except Exception as exc:
            logger.debug("recoleta %s falhou: %s", listing.url_produto, exc)
            continue
        if raw is None:
            listing.disponivel = False
            continue
        brl = (
            round(raw.preco_brl)
            if raw.preco_brl
            else round(raw.preco * settings.usd_brl)
            if raw.moeda == "USD"
            else round(raw.preco)
        )
        listing.preco_atual = raw.preco
        listing.preco_convertido_brl = brl
        listing.disponivel = True
        db.add(
            PriceHistory(
                perfume_id=listing.perfume_id, fonte=listing.fonte, preco_brl=brl
            )
        )
        atualizados += 1
        db.commit()
    return atualizados


def _completar_pendencias(db, max_por_ciclo: int = 4) -> int:
    """Perfumes sem ficha ou sem fonte US ganham nova tentativa, aos poucos."""
    from .discovery import descobrir

    pendentes = [
        p
        for p in db.scalars(select(Perfume)).all()
        if not p.piramide or not any(l.mercado == "US" for l in p.listings)
    ][:max_por_ciclo]
    feitos = 0
    for p in pendentes:
        try:
            descobrir(db, f"{p.marca} {p.nome}", max_perfumes=1)
            feitos += 1
        except Exception as exc:
            logger.debug("pendência %s falhou: %s", p.slug, exc)
    return feitos
