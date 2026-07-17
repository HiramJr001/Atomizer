"""Adapter Perfume.com (US) — servidor renderiza tudo, sem anti-bot.

Estratégia validada em 2026-07: a página de marca (/lattafa, /hugo-boss...)
lista TODOS os produtos da marca com "As low as $X" — buscamos por marca e
filtramos pelo nome. Sem depender da busca interna deles.

Validação manual: python -m app.adapters.perfumecom "lattafa khamrah"
"""
import re
import sys

from bs4 import BeautifulSoup

from .base import BaseAdapter, RawListing

AS_LOW = re.compile(r"As low as\s*\$\s*([\d,]+\.\d{2})", re.I)
PRECO = re.compile(r"\$\s*([\d,]+\.\d{2})")
OZ = re.compile(r"([\d.]+)\s*(?:oz|ounce)", re.I)
URL_PRODUTO = re.compile(r"^/[a-z0-9-]+/[a-z0-9-]+/(?:men-cologne|women-perfume)")
NOTAS = re.compile(
    r"Top Notes?:\s*(?P<topo>.+?)\s*(?:Heart|Middle) Notes?:\s*(?P<coracao>.+?)\s*Base Notes?:\s*(?P<fundo>.+?)(?:\n|$)",
    re.I | re.S,
)


def _slugify(s: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return re.sub(r"-+", "-", s)


def _oz_para_ml(oz: float) -> int:
    return round(oz * 29.5735)


def _split_notas(txt: str) -> list[str]:
    txt = re.sub(r"\s+", " ", txt).strip(" .")
    return [n.strip(" .").capitalize() for n in re.split(r",| and ", txt) if n.strip()]


class PerfumeComAdapter(BaseAdapter):
    fonte = "perfumecom"
    fonte_label = "Perfume.com (US)"
    mercado = "US"
    base_url = "https://www.perfume.com"

    def search(self, query: str) -> list[RawListing]:
        from ..brands import separar_marca

        marca, nome = separar_marca(query)
        resultados = self._pagina_marca(marca, nome)
        if resultados:
            return resultados
        # fallback: busca interna (menos confiável, mas cobre marca desconhecida)
        url = f"{self.base_url}/search?searchtext={query.replace(' ', '+')}"
        resp = self.get(url)
        if resp.status_code != 200:
            return []
        return self._parse_cards(resp.text, filtro=None)

    def _pagina_marca(self, marca: str, nome: str) -> list[RawListing]:
        url = f"{self.base_url}/{_slugify(marca)}"
        resp = self.get(url)
        if resp.status_code != 200:
            return []
        tokens = [t for t in _slugify(nome).split("-") if len(t) >= 3]
        return self._parse_cards(resp.text, filtro=tokens)

    def _parse_cards(self, html: str, filtro: list[str] | None) -> list[RawListing]:
        from ..brands import separar_marca

        soup = BeautifulSoup(html, "lxml")
        results: list[RawListing] = []
        vistos: set[str] = set()
        for a in soup.select("a[href]"):
            href = (a.get("href") or "").split("?")[0]
            path = href.replace(self.base_url, "")
            if not URL_PRODUTO.match(path) or path in vistos:
                continue
            titulo = a.get_text(" ", strip=True)
            if not titulo or len(titulo) < 3:
                continue
            # filtra pelo nome buscado (página de marca lista a marca inteira)
            if filtro:
                t_slug = _slugify(titulo)
                if not all(tok in t_slug for tok in filtro):
                    continue
            # preço no container do card
            container, texto = a, ""
            for _ in range(4):
                container = container.parent
                if container is None:
                    break
                texto = container.get_text(" ", strip=True)
                if AS_LOW.search(texto):
                    break
            m = AS_LOW.search(texto)
            if not m:
                continue
            vistos.add(path)
            marca, nome = separar_marca(titulo)
            img = None
            if container is not None:
                img_el = container.select_one("img[src]")
                img = img_el.get("src") if img_el else None
            results.append(
                RawListing(
                    nome=nome, marca=marca,
                    preco=float(m.group(1).replace(",", "")), moeda="USD",
                    url_produto=f"{self.base_url}{path}",
                    mercado=self.mercado, fonte=self.fonte,
                    fonte_label=self.fonte_label, imagem=img,
                )
            )
        return results

    def fetch_price(self, url_produto: str) -> RawListing | None:
        resp = self.get(url_produto)
        if resp.status_code != 200:
            return None
        return self._parse_product(resp.text, url_produto)

    def fetch_details(self, url_produto: str) -> RawListing | None:
        return self.fetch_price(url_produto)

    def _parse_product(self, html: str, url: str) -> RawListing | None:
        from ..brands import separar_marca

        soup = BeautifulSoup(html, "lxml")
        h1 = soup.select_one("h1")
        if not h1:
            return None
        titulo = re.sub(
            r"\s+(Perfume|Cologne|by .*)$", "", h1.get_text(strip=True), flags=re.I
        )
        texto = soup.get_text("\n", strip=True)

        # linha a linha: tamanho define contexto, preço fecha o par
        precos: list[tuple[float, int | None, bool]] = []
        ml_atual: int | None = None
        eh_frasco = False
        for linha in texto.split("\n"):
            m_oz = OZ.search(linha)
            if m_oz:
                ml_atual = _oz_para_ml(float(m_oz.group(1)))
                eh_frasco = not re.search(
                    r"\b(Body|Travel|Deodorant|Lotion|Gel|Mini|Sample)\b", linha, re.I
                )
            m_p = PRECO.search(linha)
            if m_p:
                v = float(m_p.group(1).replace(",", ""))
                if 3 <= v <= 2000:
                    precos.append((v, ml_atual, eh_frasco))
        if not precos:
            # JSON embutido como último recurso
            for m in re.finditer(
                r'"(?:price|salePrice|listPrice|currentPrice)"\s*:\s*"?([\d,]+\.\d{2})', html
            ):
                v = float(m.group(1).replace(",", ""))
                if 3 <= v <= 2000:
                    precos.append((v, None, True))
        if not precos:
            return None
        cheios = [p for p in precos if p[2] and p[1] and p[1] >= 90]
        frascos = [p for p in precos if p[2]]
        preco, ml, _ = min(cheios or frascos or precos)

        marca, nome = separar_marca(titulo)
        og = soup.select_one('meta[property="og:image"]')
        m_notas = NOTAS.search(texto)
        piramide = None
        if m_notas:
            piramide = {
                "topo": _split_notas(m_notas.group("topo")),
                "coracao": _split_notas(m_notas.group("coracao")),
                "fundo": _split_notas(m_notas.group("fundo")),
            }
        return RawListing(
            nome=nome, marca=marca, preco=preco, moeda="USD",
            url_produto=url, mercado=self.mercado,
            fonte=self.fonte, fonte_label=self.fonte_label,
            tamanho_ml=ml, imagem=og.get("content") if og else None,
            piramide=piramide,
        )


if __name__ == "__main__":
    q = " ".join(sys.argv[1:]) or "lattafa khamrah"
    for r in PerfumeComAdapter().search(q):
        print(f"USD {r.preco:>8.2f}  [{r.marca}] {r.nome}  {r.url_produto}")
