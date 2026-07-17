"""Adapter FragranceNet (US) — segundo varejista de desconto.

ATENÇÃO: seletores defensivos, estrutura NÃO validada contra o HTML real
(o site não respondeu durante o desenvolvimento). Validar na primeira
execução: python -m app.adapters.fragrancenet asad
Se o site usar renderização por JS, este adapter retornará vazio — nesse
caso a fonte exige Playwright (fase posterior).
"""
import re
import sys

from bs4 import BeautifulSoup

from .base import BaseAdapter, RawListing

PRECO = re.compile(r"\$\s*([\d,]+\.\d{2})")
TAMANHO_OZ = re.compile(r"([\d.]+)\s*oz", re.I)


class FragranceNetAdapter(BaseAdapter):
    fonte = "fragrancenet"
    fonte_label = "FragranceNet (US)"
    mercado = "US"
    base_url = "https://www.fragrancenet.com"
    USA_CURL_CFFI = True  # também protegido por anti-bot

    def search(self, query: str) -> list[RawListing]:
        url = f"{self.base_url}/search/search.jsp?query={query.replace(' ', '+')}"
        resp = self.get(url)
        if resp.status_code != 200:
            return []
        soup = BeautifulSoup(resp.text, "lxml")
        results: list[RawListing] = []
        vistos: set[str] = set()
        # cards típicos: link para página de produto com nome + preço no container
        for a in soup.select('a[href*=".html"]'):
            href = (a.get("href") or "").split("?")[0]
            if href in vistos or "/search/" in href or len(href) < 10:
                continue
            texto_link = a.get_text(" ", strip=True)
            if not texto_link or len(texto_link) < 4:
                continue
            container = a.parent
            texto = container.get_text(" ", strip=True) if container else texto_link
            m = PRECO.search(texto)
            if not m:
                continue
            vistos.add(href)
            url_p = href if href.startswith("http") else f"{self.base_url}{href}"
            partes = texto_link.split()
            results.append(
                RawListing(
                    nome=texto_link, marca=partes[0] if partes else "",
                    preco=float(m.group(1).replace(",", "")), moeda="USD",
                    url_produto=url_p, mercado=self.mercado,
                    fonte=self.fonte, fonte_label=self.fonte_label,
                )
            )
        return results[:10]

    def fetch_price(self, url_produto: str) -> RawListing | None:
        resp = self.get(url_produto)
        if resp.status_code != 200:
            return None
        soup = BeautifulSoup(resp.text, "lxml")
        h1 = soup.select_one("h1")
        m = PRECO.search(soup.get_text(" ", strip=True))
        if not (h1 and m):
            return None
        nome = h1.get_text(strip=True)
        return RawListing(
            nome=nome, marca=nome.split()[0] if nome else "",
            preco=float(m.group(1).replace(",", "")), moeda="USD",
            url_produto=url_produto, mercado=self.mercado,
            fonte=self.fonte, fonte_label=self.fonte_label,
        )


if __name__ == "__main__":
    q = sys.argv[1] if len(sys.argv) > 1 else "asad"
    for r in FragranceNetAdapter().search(q):
        print(f"USD {r.preco:>8.2f}  {r.nome}  {r.url_produto}")
