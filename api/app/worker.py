"""Worker Celery — coleta agendada por fonte (a cada 6h por padrão)."""
from celery import Celery
from celery.schedules import crontab

from .config import settings

celery = Celery("atomizer", broker=settings.redis_url, backend=settings.redis_url)

from .adapters.registry import ADAPTERS

celery.conf.beat_schedule = {
    f"coleta-{fonte}": {
        "task": "app.worker.coletar_fonte",
        "schedule": crontab(minute=0, hour=f"*/{settings.scrape_interval_hours}"),
        "args": (fonte,),
    }
    for fonte in ADAPTERS
}
celery.conf.timezone = "America/Sao_Paulo"


@celery.task(bind=True, max_retries=3, default_retry_delay=300)
def coletar_fonte(self, fonte: str) -> int:
    """Recoleta o preço de todos os listings de uma fonte e grava snapshot."""
    from .adapters.registry import get_adapter
    from .db import SessionLocal, init_db
    from .models import Listing, PriceHistory

    adapter = get_adapter(fonte)
    if adapter is None:
        return 0

    init_db()
    atualizados = 0
    with SessionLocal() as db:
        listings = (
            db.query(Listing).filter(Listing.fonte == fonte).all()
        )
        for listing in listings:
            try:
                raw = adapter.fetch_price(listing.url_produto)
            except PermissionError:
                continue  # robots.txt proíbe — pula
            except Exception as exc:  # rede/HTML: tenta de novo depois
                self.retry(exc=exc)
                continue
            if raw is None:
                listing.disponivel = False
                continue
            listing.preco_atual = raw.preco
            listing.preco_convertido_brl = (
                raw.preco * settings.usd_brl if raw.moeda == "USD" else raw.preco
            )
            listing.disponivel = True
            db.add(
                PriceHistory(
                    perfume_id=listing.perfume_id,
                    fonte=fonte,
                    preco_brl=listing.preco_convertido_brl,
                )
            )
            atualizados += 1
        db.commit()
    return atualizados
