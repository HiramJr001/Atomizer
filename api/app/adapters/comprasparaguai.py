"""Adapter da fonte-mãe do mercado paraguaio: comprasparaguai.com.br

Estrutura validada em 2026-07: cards de busca são <a href="/perfume-{slug}_{id}/">
com título completo ("Perfume Lattafa Asad Eau de Parfum Masculino 100ML"),
preço "A partir de: US$ 19,40 / R$ 101,46" e contagem de ofertas.

Validação manual: python -m app.adapters.comprasparaguai asad
"""
import re
import sys

from bs4 import BeautifulSoup

from .base import BaseAdapter, RawListing

PRECO_USD = re.compile(r"US?\$\s*([\d.]+,\d{2}|[\d.,]+)")
PRECO_BRL = re.compile(r"R\$\s*([\d.]+,\d{2}|[\d.,]+)")
TAMANHO = re.compile(r"(\d{2,4})\s*ml", re.I)
URL_PRODUTO = re.compile(r"/perfume-[a-z0-9-]+_\d+/?$")


def _to_float(txt: str) -> float | None:
    """'1.125,00' → 1125.0 (formato pt-BR)."""
    txt = txt.strip().replace(".", "").replace(",", ".")
    try:
        return float(txt)
    except ValueError:
        return None


def limpar_nome(titulo: str) -> tuple[str, str, str | None, int | None]:
    """'Perfume Lattafa Asad Eau de Parfum Masculino 100ML'
    → (marca='Lattafa', nome='Asad', concentracao='Eau de Parfum', ml=100)"""
    t = re.sub(r"^Perfume\s+", "", titulo.strip(), flags=re.I)
    m_ml = TAMANHO.search(t)
    ml = int(m_ml.group(1)) if m_ml else None
    t = TAMANHO.sub("", t)
    t = re.sub(r"\b(Masculino|Feminino|Unissex|Unisex)\b", "", t, flags=re.I)
    conc = None
    m_conc = re.search(
        r"\b(Eau de Parfum|Eau de Toilette|Parfum|EDP|EDT|Extrait(?:\s+de\s+Parfum)?|Cologne)\b",
        t, flags=re.I,
    )
    if m_conc:
        conc = m_conc.group(1)
        t = t.replace(m_conc.group(0), "")
    from ..brands import separar_marca

    marca, nome = separar_marca(re.sub(r"\s+", " ", t).strip())
    return marca, nome, conc, ml


class ComprasParaguaiAdapter(BaseAdapter):
    fonte = "comprasparaguai"
    fonte_label = "Compras Paraguai"
    mercado = "PY"
    base_url = "https://www.comprasparaguai.com.br"

    def search(self, query: str) -> list[RawListing]:
        url = f"{self.base_url}/busca/?q={query.replace(' ', '+')}"
        resp = self.get(url)
        resp.raise_for_status()
        results = self._parse_list(resp.text)
        # query longa demais pode zerar a busca deles — tenta com 2 termos
        if not results and len(query.split()) > 2:
            curto = " ".join(query.split()[:2])
            resp = self.get(f"{self.base_url}/busca/?q={curto.replace(' ', '+')}")
            if resp.status_code == 200:
                results = self._parse_list(resp.text)
        return results

    def fetch_price(self, url_produto: str) -> RawListing | None:
        resp = self.get(url_produto)
        if resp.status_code != 200:
            return None
        soup = BeautifulSoup(resp.text, "lxml")
        titulo_el = soup.select_one("h1")
        texto = soup.get_text(" ", strip=True)
        m_usd = PRECO_USD.search(texto)
        m_brl = PRECO_BRL.search(texto)
        if not (titulo_el and (m_usd or m_brl)):
            return None
        titulo = titulo_el.get_text(strip=True)
        marca, nome, conc, ml = limpar_nome(titulo)
        preco_usd = _to_float(m_usd.group(1)) if m_usd else None
        preco_brl = _to_float(m_brl.group(1)) if m_brl else None
        og = soup.select_one('meta[property="og:image"]')
        og_url = og.get("content") if og else None
        if og_url:
            og_url = re.sub(r"_\d+x\d+(\.\w+)$", r"\1", og_url)
        return RawListing(
            nome=nome, marca=marca,
            preco=preco_usd or preco_brl or 0.0,
            moeda="USD" if preco_usd else "BRL",
            preco_brl=preco_brl,
            url_produto=url_produto, mercado=self.mercado,
            fonte=self.fonte, fonte_label=self.fonte_label,
            tamanho_ml=ml, concentracao=conc,
            imagem=og_url,
        )

    # ------------------------------------------------------------------

    def _parse_list(self, html: str) -> list[RawListing]:
        soup = BeautifulSoup(html, "lxml")
        results: list[RawListing] = []
        vistos: set[str] = set()
        for a in soup.select('a[href*="/perfume-"]'):
            href = (a.get("href") or "").split("?")[0]
            if not URL_PRODUTO.search(href) or href in vistos:
                continue
            titulo = (a.get("title") or a.get_text(" ", strip=True) or "").strip()
            if len(titulo) < 8:  # âncora da imagem sem texto — espera a de texto
                continue
            vistos.add(href)
            url = href if href.startswith("http") else f"{self.base_url}{href}"

            # preço está no card (container pai do link)
            container = a
            texto_card = ""
            for _ in range(4):
                container = container.parent
                if container is None:
                    break
                texto_card = container.get_text(" ", strip=True)
                if PRECO_USD.search(texto_card) or PRECO_BRL.search(texto_card):
                    break
            m_usd = PRECO_USD.search(texto_card)
            m_brl = PRECO_BRL.search(texto_card)
            if not (m_usd or m_brl):
                continue
            preco_usd = _to_float(m_usd.group(1)) if m_usd else None
            preco_brl = _to_float(m_brl.group(1)) if m_brl else None
            if not (preco_usd or preco_brl):
                continue
            marca, nome, conc, ml = limpar_nome(titulo)
            img = container.select_one("img[data-src], img[src]") if container else None
            img_url = (img.get("data-src") or img.get("src")) if img else None
            if img_url and "loading-images" in img_url:
                img_url = img.get("data-src") if img else None
            if img_url:
                # thumbnail 200x200 → imagem cheia (mesmo arquivo sem o sufixo)
                img_url = re.sub(r"_\d+x\d+(\.\w+)$", r"\1", img_url)
            results.append(
                RawListing(
                    nome=nome, marca=marca,
                    preco=preco_usd or preco_brl or 0.0,
                    moeda="USD" if preco_usd else "BRL",
                    preco_brl=preco_brl,
                    url_produto=url, mercado=self.mercado,
                    fonte=self.fonte, fonte_label=self.fonte_label,
                    tamanho_ml=ml, concentracao=conc, imagem=img_url,
                )
            )
        return results


if __name__ == "__main__":
    q = sys.argv[1] if len(sys.argv) > 1 else "asad"
    for r in ComprasParaguaiAdapter().search(q):
        print(f"{r.moeda} {r.preco:>9.2f}  [{r.marca}] {r.nome} {r.tamanho_ml or '?'}ml  {r.url_produto}")
