"""Lógica do veredito — porta fiel de lib/verdict.ts do frontend.

🟢 COMPRAR_AGORA  — preço ≤ 90% da média 90d, ou mínima histórica
🟡 PRECO_JUSTO    — 90–105% da média
🔴 ACIMA_DA_MEDIA — > 105% da média, MESMO sendo a opção mais barata hoje
"""
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from statistics import mean, pstdev

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Listing, Perfume, PriceHistory


@dataclass
class VerdictResult:
    verdict: str
    preco_minimo: float
    media_90d: float
    minima_historica: float
    desconto_vs_media: float
    z_score: float
    fonte_mais_barata: str
    explicacao: str


def compute_verdict(db: Session, perfume: Perfume) -> VerdictResult | None:
    ativos = [l for l in perfume.listings if l.disponivel]
    if not ativos:
        return None
    mais_barata = min(ativos, key=lambda l: l.preco_convertido_brl)
    preco_min = mais_barata.preco_convertido_brl

    from sqlalchemy import func

    corte = datetime.now(timezone.utc) - timedelta(days=90)
    # menor preço POR DIA — snapshots de fontes caras não podem inflar a média
    precos_90d = [
        r.preco
        for r in db.execute(
            select(func.min(PriceHistory.preco_brl).label("preco"))
            .where(
                PriceHistory.perfume_id == perfume.id,
                PriceHistory.coletado_em >= corte,
            )
            .group_by(func.date(PriceHistory.coletado_em))
        ).all()
    ]
    todos = [
        r.preco
        for r in db.execute(
            select(func.min(PriceHistory.preco_brl).label("preco"))
            .where(PriceHistory.perfume_id == perfume.id)
            .group_by(func.date(PriceHistory.coletado_em))
        ).all()
    ]

    # fallback: sem histórico suficiente, o preço atual é a única referência
    media = mean(precos_90d) if precos_90d else preco_min
    minima = min(todos + [preco_min]) if todos else preco_min
    desvio = pstdev(precos_90d) if len(precos_90d) > 1 else 0.0
    z = (preco_min - media) / desvio if desvio > 0 else 0.0
    desconto = ((preco_min - media) / media) * 100 if media else 0.0
    ratio = preco_min / media if media else 1.0

    # histórico insuficiente (< 5 dias distintos de coleta): sem base para
    # veredito — ser honesto vale mais que um falso "COMPRAR AGORA"
    if len(todos) < 5:
        return VerdictResult(
            verdict="MONITORANDO",
            preco_minimo=preco_min,
            media_90d=media,
            minima_historica=minima,
            desconto_vs_media=0.0,
            z_score=0.0,
            fonte_mais_barata=mais_barata.fonte_label,
            explicacao=(
                f"Alvo em observação: {len(todos)} dia(s) de coleta. O veredito "
                f"de compra sai após ~5 dias de histórico — os preços são "
                f"registrados automaticamente a cada ciclo."
            ),
        )

    if ratio <= 0.9 or preco_min <= minima:
        verdict = "COMPRAR_AGORA"
        if preco_min <= minima:
            explicacao = (
                f"Mínima histórica detectada: R$ {preco_min:,.0f} nunca foi "
                "visto na janela monitorada."
            )
        else:
            explicacao = (
                f"Menor preço atual está {abs(desconto):.1f}% abaixo da média "
                f"de 90 dias (R$ {media:,.0f}). Janela de compra aberta."
            )
    elif ratio <= 1.05:
        verdict = "PRECO_JUSTO"
        explicacao = (
            f"Preço dentro da faixa normal: {desconto:+.1f}% vs. média de 90 "
            "dias. Sem urgência."
        )
    else:
        verdict = "ACIMA_DA_MEDIA"
        explicacao = (
            f"Atenção: mesmo a fonte mais barata ({mais_barata.fonte_label}) "
            f"está {desconto:.1f}% ACIMA da média de 90 dias (R$ {media:,.0f}). "
            f"Já esteve em R$ {minima:,.0f}. Recomendação: aguardar."
        )

    return VerdictResult(
        verdict=verdict,
        preco_minimo=preco_min,
        media_90d=media,
        minima_historica=minima,
        desconto_vs_media=desconto,
        z_score=z,
        fonte_mais_barata=mais_barata.fonte_label,
        explicacao=explicacao,
    )
