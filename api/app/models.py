from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, JSON, String, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Perfume(Base):
    __tablename__ = "perfumes"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(160), unique=True, index=True)
    nome: Mapped[str] = mapped_column(String(160), index=True)
    marca: Mapped[str] = mapped_column(String(120), index=True)
    ano_lancamento: Mapped[int | None] = mapped_column(Integer, nullable=True)
    perfumista: Mapped[str | None] = mapped_column(String(160), nullable=True)
    genero: Mapped[str | None] = mapped_column(String(40), nullable=True)
    concentracao: Mapped[str | None] = mapped_column(String(60), nullable=True)
    tamanho_ml: Mapped[int | None] = mapped_column(Integer, nullable=True)
    descricao: Mapped[str | None] = mapped_column(String, nullable=True)
    historia: Mapped[str | None] = mapped_column(String, nullable=True)
    imagem: Mapped[str | None] = mapped_column(String, nullable=True)
    piramide: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    aliases: Mapped[list | None] = mapped_column(JSON, nullable=True)

    listings: Mapped[list["Listing"]] = relationship(
        back_populates="perfume", cascade="all, delete-orphan"
    )


class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(primary_key=True)
    perfume_id: Mapped[int] = mapped_column(ForeignKey("perfumes.id"), index=True)
    fonte: Mapped[str] = mapped_column(String(80), index=True)
    fonte_label: Mapped[str] = mapped_column(String(120))
    mercado: Mapped[str] = mapped_column(String(2))  # PY | BR | US
    preco_atual: Mapped[float] = mapped_column(Float)
    moeda: Mapped[str] = mapped_column(String(3))
    preco_convertido_brl: Mapped[float] = mapped_column(Float)
    url_produto: Mapped[str] = mapped_column(String)
    disponivel: Mapped[bool] = mapped_column(Boolean, default=True)
    atualizado_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    perfume: Mapped[Perfume] = relationship(back_populates="listings")


class PriceHistory(Base):
    """Snapshot recorrente de preço — hypertable no TimescaleDB."""

    __tablename__ = "price_history"

    # PK composta (sem autoincrement): compatível com hypertable do Timescale,
    # que exige a coluna de tempo na chave, e com o fallback SQLite.
    perfume_id: Mapped[int] = mapped_column(
        ForeignKey("perfumes.id"), primary_key=True, index=True
    )
    fonte: Mapped[str] = mapped_column(String(80), primary_key=True)
    preco_brl: Mapped[float] = mapped_column(Float)
    coletado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, primary_key=True, index=True
    )
