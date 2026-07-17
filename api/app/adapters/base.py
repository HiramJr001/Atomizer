"""Contrato de adapter — 1 adapter isolado por fonte.

Se o HTML de uma fonte mudar, só o adapter dela quebra; o resto do
sistema continua de pé. Todo adapter respeita robots.txt e rate limit.
"""
import time
import urllib.robotparser
from abc import ABC, abstractmethod
from dataclasses import dataclass
from urllib.parse import urlparse

import httpx

from ..config import settings


@dataclass
class RawListing:
    """Resultado bruto de coleta, antes de normalização/dedup."""

    nome: str
    marca: str
    preco: float
    moeda: str  # USD | BRL
    url_produto: str
    mercado: str  # PY | BR | US
    fonte: str
    fonte_label: str
    tamanho_ml: int | None = None
    imagem: str | None = None
    disponivel: bool = True
    preco_brl: float | None = None  # quando a fonte já dá o valor em R$
    concentracao: str | None = None
    genero: str | None = None
    descricao: str | None = None
    piramide: dict | None = None  # {topo:[], coracao:[], fundo:[]}


class BaseAdapter(ABC):
    fonte: str
    fonte_label: str
    mercado: str
    base_url: str

    _last_request: dict[str, float] = {}
    _robots_cache: dict[str, urllib.robotparser.RobotFileParser] = {}
    # circuit breaker: domínio bloqueado (403 repetido) descansa 10 min
    _cooldown_until: dict[str, float] = {}
    _falhas_403: dict[str, int] = {}

    def __init__(self) -> None:
        # robots.txt cacheado por domínio — buscar 1x por processo, não por busca
        cached = BaseAdapter._robots_cache.get(self.base_url)
        if cached is not None:
            self._robots = cached
            return
        self._robots = urllib.robotparser.RobotFileParser()
        try:
            resp = httpx.get(
                f"{self.base_url}/robots.txt",
                headers={"User-Agent": settings.user_agent},
                timeout=6,
                follow_redirects=True,
            )
            if resp.status_code == 200:
                self._robots.parse(resp.text.splitlines())
            else:
                self._robots.allow_all = True
        except Exception:
            self._robots.allow_all = True
        BaseAdapter._robots_cache[self.base_url] = self._robots

    def can_fetch(self, url: str) -> bool:
        try:
            return self._robots.can_fetch(settings.user_agent, url)
        except Exception:
            return True

    def _throttle(self, url: str) -> None:
        """Rate limit por domínio."""
        domain = urlparse(url).netloc
        last = BaseAdapter._last_request.get(domain, 0.0)
        wait = settings.rate_limit_seconds - (time.monotonic() - last)
        if wait > 0:
            time.sleep(wait)
        BaseAdapter._last_request[domain] = time.monotonic()

    # fontes que exigem fingerprint de navegador desde a 1ª requisição
    USA_CURL_CFFI = False

    def get(self, url: str) -> httpx.Response:
        if not self.can_fetch(url):
            raise PermissionError(f"robots.txt proíbe: {url}")
        domain = urlparse(url).netloc
        ate = BaseAdapter._cooldown_until.get(domain, 0.0)
        if time.monotonic() < ate:
            raise ConnectionError(
                f"{domain} em cooldown (bloqueio 403) por mais "
                f"{int(ate - time.monotonic())}s — evitando piorar o bloqueio"
            )
        self._throttle(url)
        headers = {
            "User-Agent": settings.user_agent,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        }

        def _via_curl() -> httpx.Response | None:
            try:
                from curl_cffi import requests as creq

                r2 = creq.get(url, impersonate="chrome", timeout=30)
                return httpx.Response(
                    status_code=r2.status_code,
                    text=r2.text,
                    request=httpx.Request("GET", url),
                )
            except Exception:
                return None

        resp = None
        if self.USA_CURL_CFFI:
            resp = _via_curl()
        if resp is None:
            resp = httpx.get(url, headers=headers, timeout=30, follow_redirects=True)
            if resp.status_code in (403, 429) and not self.USA_CURL_CFFI:
                self._throttle(url)
                resp = _via_curl() or resp

        if resp.status_code in (403, 429):
            n = BaseAdapter._falhas_403.get(domain, 0) + 1
            BaseAdapter._falhas_403[domain] = n
            if n >= 3:
                BaseAdapter._cooldown_until[domain] = time.monotonic() + 600
                BaseAdapter._falhas_403[domain] = 0
        else:
            BaseAdapter._falhas_403[domain] = 0
        return resp

    @abstractmethod
    def search(self, query: str) -> list[RawListing]:
        """Busca produtos na fonte."""

    @abstractmethod
    def fetch_price(self, url_produto: str) -> RawListing | None:
        """Recoleta o preço de um produto já conhecido."""
