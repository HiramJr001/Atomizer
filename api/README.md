# Atomizer API

Backend FastAPI + TimescaleDB + Celery para coleta e veredito de preços.

## Rodar com Docker (recomendado)

```bash
cd api
docker compose up --build
# em outro terminal, popular o banco:
docker compose exec api python -m app.seed
```

API em http://localhost:8000 (docs em `/docs`).

## Rodar sem Docker (SQLite, para testar rápido)

```bash
cd api
pip install -r requirements.txt
python -m app.seed
uvicorn app.main:app --reload
```

Sem `DATABASE_URL` definido, usa SQLite local (sem hypertable — só p/ dev).

## Endpoints

- `GET /perfumes` — todos, com listings e veredito calculado
- `GET /perfumes/{slug}` — um perfume
- `GET /perfumes/{slug}/historico?dias=365` — série de menor preço diário
- `GET /search?q=...` — busca via Meilisearch (typo-tolerance, sinônimos de
  marca, notas olfativas); sem Meilisearch de pé, cai para ILIKE + fuzzy
  automaticamente. O índice sincroniza no seed (`app/search.py:sync_index`).

## Descoberta ao vivo

Busque qualquer perfume: se não estiver no catálogo, pressionar ENTER no
front (ou chamar `GET /search?q=...&live=true`) consulta todas as fontes
reais em paralelo, deduplica por marca+nome+tamanho, cadastra o perfume
com listings e o coloca no monitoramento recorrente.

Validação manual dos adapters contra os sites reais (rodar na SUA máquina):

```bash
python -m app.adapters.comprasparaguai asad     # estrutura validada
python -m app.adapters.fragrancex asad          # estrutura validada
python -m app.adapters.fragrancenet asad        # defensivo, não validado
python -m app.discovery "khamrah"               # pipeline completo
```

## Coleta

- `app/adapters/base.py` — contrato: robots.txt, rate limit por domínio, UA fixo
- `app/adapters/comprasparaguai.py` — fonte-mãe PY. Validar seletores na 1ª execução:
  `python -m app.adapters.comprasparaguai sauvage`
- `app/worker.py` — Celery beat recoleta cada fonte a cada 6h e grava snapshot
  em `price_history` (hypertable no Timescale)

> Antes de coletar em produção: conferir Termos de Uso das fontes e priorizar
> parceria/afiliados (Awin, Rakuten) sobre raspagem crua.
