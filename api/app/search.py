"""Busca — Meilisearch quando disponível, fallback ILIKE+fuzzy sem ele.

O Meilisearch dá typo-tolerance nativa, sinônimos de marca e busca por
notas olfativas. Se o serviço não estiver de pé (ex: dev sem Docker),
tudo continua funcionando via fallback em SQL/Python.
"""
from __future__ import annotations

import logging

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .config import settings
from .models import Perfume

logger = logging.getLogger(__name__)

INDEX = "perfumes"

SINONIMOS = {
    "ysl": ["yves saint laurent"],
    "yves saint laurent": ["ysl"],
    "ch": ["carolina herrera"],
    "carolina herrera": ["ch"],
    "mfk": ["maison francis kurkdjian"],
    "maison francis kurkdjian": ["mfk"],
    "adg": ["acqua di gio", "armani"],
    "jpg": ["jean paul gaultier"],
    "bdc": ["bleu de chanel"],
    "br540": ["baccarat rouge 540"],
}


def _client():
    """Retorna cliente Meilisearch ou None se indisponível."""
    try:
        import meilisearch  # import tardio: dependência opcional

        client = meilisearch.Client(settings.meili_url, settings.meili_key or None)
        client.health()
        return client
    except Exception:
        return None


def sync_index(db: Session) -> bool:
    """(Re)indexa todos os perfumes. Chamar após seed/coleta."""
    client = _client()
    if client is None:
        logger.info("meilisearch indisponível — usando fallback de busca")
        return False
    perfumes = db.scalars(select(Perfume)).all()
    docs = []
    for p in perfumes:
        pir = p.piramide or {}
        docs.append(
            {
                "id": p.id,
                "slug": p.slug,
                "nome": p.nome,
                "marca": p.marca,
                "perfumista": p.perfumista,
                "aliases": p.aliases or [],
                "notas": (pir.get("topo", []) + pir.get("coracao", [])
                          + pir.get("fundo", [])),
            }
        )
    index = client.index(INDEX)
    index.update_settings(
        {
            "searchableAttributes": ["nome", "marca", "aliases", "notas", "perfumista"],
            "synonyms": SINONIMOS,
            "typoTolerance": {"enabled": True},
        }
    )
    index.add_documents(docs, primary_key="id")
    return True


def search_perfumes(db: Session, q: str, limit: int = 6) -> list[Perfume]:
    client = _client()
    if client is not None:
        try:
            hits = client.index(INDEX).search(q, {"limit": limit})["hits"]
            if hits:
                ids = [h["id"] for h in hits]
                found = db.scalars(select(Perfume).where(Perfume.id.in_(ids))).all()
                by_id = {p.id: p for p in found}
                return [by_id[i] for i in ids if i in by_id]
        except Exception:
            logger.warning("meilisearch falhou na query — caindo para fallback")

    # ---------- fallback: ILIKE + fuzzy em Python ----------
    like = f"%{q}%"
    perfumes = db.scalars(
        select(Perfume).where(
            or_(Perfume.nome.ilike(like), Perfume.marca.ilike(like))
        )
    ).all()
    if not perfumes:
        todos = db.scalars(select(Perfume)).all()
        ql = q.lower()
        perfumes = [
            p
            for p in todos
            if any(ql in (a or "").lower() for a in (p.aliases or []))
            or _lev(ql, p.nome.lower()) <= max(2, len(ql) // 4)
        ]
    return perfumes[:limit]


def _lev(a: str, b: str) -> int:
    if not a or not b:
        return max(len(a), len(b))
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]
