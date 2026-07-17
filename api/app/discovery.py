"""Descoberta ao vivo: busca sem resultado no banco → consulta todas as
fontes em paralelo, normaliza/deduplica e cadastra o perfume com seus
listings. A partir daí ele entra no monitoramento recorrente do worker.

Validação manual: python -m app.discovery "cloud ariana"
"""
from __future__ import annotations

import logging
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed

from sqlalchemy import select
from sqlalchemy.orm import Session

from .adapters.base import RawListing
from .adapters.registry import all_adapters
from .config import settings
from .models import Listing, Perfume, PriceHistory

logger = logging.getLogger(__name__)


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def _slug(marca: str, nome: str, ml: int | None) -> str:
    base = _norm(f"{marca} {nome}")
    if ml:
        base += f" {ml}"
    return re.sub(r"\s+", "-", base)[:150]


def _chave(r: RawListing) -> str:
    """Chave canônica de dedup: marca + nome normalizado + tamanho."""
    return f"{_norm(r.marca)}|{_norm(r.nome)}|{r.tamanho_ml or 0}"


def _brl(r: RawListing) -> float:
    if r.preco_brl:
        return round(r.preco_brl)
    if r.moeda == "USD":
        return round(r.preco * settings.usd_brl)
    return round(r.preco)


def _relevante(r: RawListing, query: str) -> bool:
    """Filtra resultados fora do assunto (busca de sites devolve lixo junto)."""
    q = _norm(query)
    alvo = _norm(f"{r.marca} {r.nome}")
    tokens = [t for t in q.split() if len(t) >= 3]
    if not tokens:
        return True
    return any(t in alvo for t in tokens)


def coletar_fontes(query: str) -> list[RawListing]:
    """Consulta todos os adapters em paralelo; falha de um não afeta os outros."""
    resultados: list[RawListing] = []
    adapters = all_adapters()
    with ThreadPoolExecutor(max_workers=len(adapters)) as ex:
        futuros = {ex.submit(a.search, query): a for a in adapters}
        for fut in as_completed(futuros, timeout=60):
            adapter = futuros[fut]
            try:
                achados = fut.result()
                logger.info("%s: %d resultados", adapter.fonte, len(achados))
                resultados.extend(achados)
            except Exception as exc:
                logger.warning("%s falhou: %s", adapter.fonte, exc)
    return [r for r in resultados if r.preco > 0 and _relevante(r, query)]


def descobrir(db: Session, query: str, max_perfumes: int = 5) -> list[Perfume]:
    """Descobre, deduplica e persiste perfumes novos para uma busca."""
    brutos = coletar_fontes(query)
    if not brutos:
        return []

    # agrupa por chave canônica (mesmo perfume em fontes diferentes)
    grupos: dict[str, list[RawListing]] = {}
    for r in brutos:
        grupos.setdefault(_chave(r), []).append(r)

    # grupos com mais fontes primeiro; corta o excesso
    ordenados = sorted(grupos.values(), key=len, reverse=True)[:max_perfumes]

    criados: list[Perfume] = []
    for grupo in ordenados:
        ref = grupo[0]
        # complemento US: se nenhuma fonte americana entrou (a busca do
        # FragranceX pode ser proibida pelo robots.txt), tenta a URL direta
        # do produto derivada de marca+nome — página de produto é permitida.
        if not any(r.mercado == "US" for r in grupo):
            try:
                from .adapters.registry import get_adapter as _ga

                pc = _ga("perfumecom")
                achados_us = (
                    pc.search(f"{ref.marca} {ref.nome}") if pc else []
                )
                if achados_us:
                    grupo.append(achados_us[0])
                    logger.info(
                        "complemento US (perfume.com): %s",
                        achados_us[0].url_produto,
                    )
            except Exception:
                pass
        slug = _slug(ref.marca, ref.nome, ref.tamanho_ml)
        existente = db.scalar(select(Perfume).where(Perfume.slug == slug))

        # enriquecimento: página de produto US traz pirâmide/descrição
        detalhes = None
        precisa_ficha = existente is None or not (existente.piramide and existente.descricao)
        us = next((r for r in grupo if r.mercado == "US"), None)
        if us and precisa_ficha:
            if us.piramide or us.descricao:
                detalhes = us  # ficha já veio junto — sem re-fetch
            else:
                try:
                    from .adapters.registry import get_adapter

                    adapter = get_adapter(us.fonte)
                    detalhes = (
                        adapter.fetch_details(us.url_produto)
                        if adapter and hasattr(adapter, "fetch_details")
                        else None
                    )
                except Exception:
                    detalhes = None

        if existente:
            # preenche só o que falta — nunca sobrescreve ficha existente
            if detalhes:
                if not existente.piramide and detalhes.piramide:
                    existente.piramide = detalhes.piramide
                if not existente.descricao and detalhes.descricao:
                    existente.descricao = detalhes.descricao
                if not existente.imagem and detalhes.imagem:
                    existente.imagem = detalhes.imagem
            _mesclar_listings(db, existente, grupo)
            criados.append(existente)
            continue

        p = Perfume(
            slug=slug,
            nome=ref.nome.title() if ref.nome.islower() else ref.nome,
            marca=ref.marca.title() if ref.marca.islower() else ref.marca,
            concentracao=ref.concentracao or (detalhes.concentracao if detalhes else None),
            tamanho_ml=ref.tamanho_ml or (detalhes.tamanho_ml if detalhes else None),
            genero=ref.genero,
            imagem=next((r.imagem for r in grupo if r.imagem), None)
            or (detalhes.imagem if detalhes else None),
            descricao=(detalhes.descricao if detalhes else None),
            piramide=(detalhes.piramide if detalhes else None),
            aliases=[query] if _norm(query) not in _norm(ref.nome) else [],
        )
        db.add(p)
        db.flush()
        _mesclar_listings(db, p, grupo)
        criados.append(p)
        logger.info("descoberto: %s — %s (%d fontes)", p.marca, p.nome, len(grupo))

    db.commit()

    # indexa os novos no meilisearch (se estiver de pé)
    try:
        from .search import sync_index

        sync_index(db)
    except Exception:
        pass
    return criados


def _mesclar_listings(db: Session, p: Perfume, grupo: list[RawListing]) -> None:
    """Cria/atualiza 1 listing por fonte + snapshot de histórico."""
    for r in grupo:
        brl = _brl(r)
        listing = db.scalar(
            select(Listing).where(
                Listing.perfume_id == p.id, Listing.fonte == r.fonte
            )
        )
        if listing is None:
            listing = Listing(
                perfume_id=p.id, fonte=r.fonte, fonte_label=r.fonte_label,
                mercado=r.mercado, preco_atual=r.preco, moeda=r.moeda,
                preco_convertido_brl=brl, url_produto=r.url_produto,
                disponivel=True,
            )
            db.add(listing)
        else:
            listing.preco_atual = r.preco
            listing.preco_convertido_brl = brl
            listing.url_produto = r.url_produto
            listing.disponivel = True
        db.add(PriceHistory(perfume_id=p.id, fonte=r.fonte, preco_brl=brl))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    q = " ".join(sys.argv[1:]) or "asad"
    from .db import SessionLocal, init_db

    init_db()
    with SessionLocal() as db:
        novos = descobrir(db, q)
        for p in novos:
            print(f"+ {p.marca} {p.nome} ({p.tamanho_ml}ml) — {len(p.listings)} listings")
