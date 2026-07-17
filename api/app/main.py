from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .db import get_session, init_db
from .models import Perfume, PriceHistory
from .schemas import PerfumeOut, PricePointOut, VerdictOut
from .search import search_perfumes
from .verdict import compute_verdict


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    from .autopilot import start_background

    start_background()  # bootstrap + coleta recorrente, tudo sozinho
    yield


app = FastAPI(title="Atomizer API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


def _out(db: Session, p: Perfume) -> PerfumeOut:
    out = PerfumeOut.model_validate(p)
    v = compute_verdict(db, p)
    if v:
        out.veredito = VerdictOut(**v.__dict__)
    return out


@app.get("/health")
def health():
    return {"status": "operational"}


@app.get("/perfumes", response_model=list[PerfumeOut])
def list_perfumes(db: Session = Depends(get_session)):
    perfumes = db.scalars(select(Perfume)).all()
    return [_out(db, p) for p in perfumes]


@app.get("/perfumes/{slug}", response_model=PerfumeOut)
def get_perfume(slug: str, db: Session = Depends(get_session)):
    p = db.scalar(select(Perfume).where(Perfume.slug == slug))
    if not p:
        raise HTTPException(404, "perfume não encontrado")
    return _out(db, p)


@app.post("/perfumes/{slug}/refresh", response_model=PerfumeOut)
def refresh_perfume(slug: str, db: Session = Depends(get_session)):
    """Re-varre todas as fontes para um perfume já cadastrado (novas fontes,
    preços atualizados, complemento US). Útil para itens descobertos quando
    nem todas as fontes responderam."""
    p = db.scalar(select(Perfume).where(Perfume.slug == slug))
    if not p:
        raise HTTPException(404, "perfume não encontrado")
    from .discovery import descobrir

    try:
        descobrir(db, f"{p.marca} {p.nome}")
    except Exception:
        pass
    db.refresh(p)
    return _out(db, p)


@app.get("/perfumes/{slug}/historico", response_model=list[PricePointOut])
def get_historico(slug: str, dias: int = 365, db: Session = Depends(get_session)):
    p = db.scalar(select(Perfume).where(Perfume.slug == slug))
    if not p:
        raise HTTPException(404, "perfume não encontrado")
    rows = db.execute(
        select(
            func.date(PriceHistory.coletado_em).label("dia"),
            func.min(PriceHistory.preco_brl).label("preco"),
        )
        .where(PriceHistory.perfume_id == p.id)
        .group_by(func.date(PriceHistory.coletado_em))
        .order_by(func.date(PriceHistory.coletado_em))
    ).all()
    return [
        PricePointOut(coletado_em=str(r.dia), preco_brl=r.preco) for r in rows[-dias:]
    ]


@app.get("/search", response_model=list[PerfumeOut])
def search(q: str, live: bool = True, db: Session = Depends(get_session)):
    """Meilisearch (typo-tolerance, sinônimos, notas) com fallback ILIKE+fuzzy.

    Se nada for encontrado no banco e `live=true` (padrão), dispara a
    descoberta ao vivo: consulta todas as fontes reais em paralelo,
    cadastra o que encontrar e devolve — o perfume passa a ser monitorado.
    """
    perfumes = search_perfumes(db, q)
    if not perfumes and live and len(q.strip()) >= 3:
        from .discovery import descobrir

        try:
            perfumes = descobrir(db, q)
        except Exception:
            perfumes = []
    return [_out(db, p) for p in perfumes]
