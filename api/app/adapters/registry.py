"""Registry central de adapters — 1 por fonte, isolados entre si.

Fontes ativas (comprovadamente funcionais sem anti-bot):
  - comprasparaguai (PY) — agregador, cobre múltiplas lojas de uma vez
  - perfumecom (US)      — página de marca renderizada no servidor

FragranceX/FragranceNet ficam fora do registry: o Akamai deles bloqueia
clientes automatizados com frequência. O código continua em
adapters/fragrancex.py caso queira reativar (basta adicionar aqui).
"""
from .base import BaseAdapter
from .comprasparaguai import ComprasParaguaiAdapter
from .perfumecom import PerfumeComAdapter

ADAPTERS: dict[str, type[BaseAdapter]] = {
    ComprasParaguaiAdapter.fonte: ComprasParaguaiAdapter,
    PerfumeComAdapter.fonte: PerfumeComAdapter,
}

_instances: dict[str, BaseAdapter] = {}


def get_adapter(fonte: str) -> BaseAdapter | None:
    cls = ADAPTERS.get(fonte)
    if cls is None:
        return None
    if fonte not in _instances:
        _instances[fonte] = cls()
    return _instances[fonte]


def all_adapters() -> list[BaseAdapter]:
    return [a for f in ADAPTERS if (a := get_adapter(f))]
