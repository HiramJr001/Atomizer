"""Adapter FragranceX (US) — varejista de desconto com ficha rica.

Estrutura validada em 2026-07:
- Busca: /search/search_results?stext={q} → cards <a href="/products/{marca}/{slug}-perfume|cologne">
  com h2 (nome), "by {Marca}" e "As low as $X".
- Produto: título h1, tamanhos "3.4 Oz - EDP" com preço "$27.46",
  seção "Notes:" com "Top Notes: ... Heart Notes: ... Base Notes: ...",
  descrição em "About {nome}".

Bônus: fetch_details() extrai descrição + pirâmide olfativa — usado para
enriquecer a ficha de perfumes descobertos ao vivo.

Validação manual: python -m app.adapters.fragrancex asad
"""
import re
import sys

from bs4 import BeautifulSoup

from .base import BaseAdapter, RawListing

PRECO = re.compile(r"\$\s*([\d,]+\.\d{2})")
AS_LOW = re.compile(r"As low as\s*\$\s*([\d,]+\.\d{2})", re.I)
OZ = re.compile(r"([\d.]+)\s*Oz", re.I)
URL_PRODUTO = re.compile(r"/products/[a-z0-9-]+/[a-z0-9-]+-(?:perfume|cologne)$")
NOTAS = re.compile(
    r"Top Notes?:\s*(?P<topo>.+?)\s*(?:Heart|Middle) Notes?:\s*(?P<coracao>.+?)\s*Base Notes?:\s*(?P<fundo>.+?)(?:\n|$)",
    re.I | re.S,
)


def _oz_para_ml(oz: float) -> int:
    return round(oz * 29.5735)


def _split_notas(txt: str) -> list[str]:
    txt = re.sub(r"\s+", " ", txt).strip(" .")
    return [n.strip(" .").capitalize() for n in re.split(r",| and ", txt) if n.strip()]


class FragranceXAdapter(BaseAdapter):
    fonte = "fragrancex"
    fonte_label = "FragranceX (US)"
    mercado = "US"
    base_url = "https://www.fragrancex.com"
    USA_CURL_CFFI = True  # Akamai bloqueia httpx puro — Chrome real desde a 1ª

    def search(self, query: str) -> list[RawListing]:
        url = f"{self.base_url}/search/search_results?stext={query.replace(' ', '+')}"
        resp = self.get(url)
        resp.raise_for_status()
        return self._parse_list(resp.text)

    def fetch_price(self, url_produto: str) -> RawListing | None:
        resp = self.get(url_produto)
        if resp.status_code != 200:
            return None
        return self._parse_product(resp.text, url_produto)

    def fetch_details(self, url_produto: str) -> RawListing | None:
        """Igual a fetch_price, mas o parse já traz descrição + pirâmide."""
        return self.fetch_price(url_produto)

    def fetch_by_name(self, marca: str, nome: str) -> RawListing | None:
        """Deriva a URL do produto a partir de marca+nome — não usa a busca
        do site (que o robots.txt deles pode proibir). Padrão observado:
        /products/{marca-slug}/{marca-slug}-{nome-slug}-(perfume|cologne)"""

        def slugify(s: str) -> str:
            s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
            return re.sub(r"-+", "-", s)

        marca_s, nome_s = slugify(marca), slugify(nome)
        candidatos = []
        for sufixo in ("perfume", "cologne"):
            candidatos.append(f"{self.base_url}/products/{marca_s}/{marca_s}-{nome_s}-{sufixo}")
            candidatos.append(f"{self.base_url}/products/{marca_s}/{nome_s}-{sufixo}")
        for url in candidatos:
            try:
                r = self.fetch_price(url)
            except PermissionError:
                return None  # robots proíbe produto também — respeitar e parar
            except Exception:
                continue
            if r and r.preco > 0:
                return r
        return None

    # ------------------------------------------------------------------

    def _parse_list(self, html: str) -> list[RawListing]:
        soup = BeautifulSoup(html, "lxml")
        results: list[RawListing] = []
        vistos: set[str] = set()
        for a in soup.select('a[href*="/products/"]'):
            href = (a.get("href") or "").split("?")[0].rstrip("/")
            path = href.replace(self.base_url, "")
            if not URL_PRODUTO.search(path) or path in vistos:
                continue
            nome = ""
            # duas formas observadas: <a><h2>Nome</h2></a> e <h2><a>Nome</a></h2>
            h2 = a.select_one("h2") or (
                a.parent if a.parent and a.parent.name == "h2" else None
            )
            if h2 is not None:
                nome = h2.get_text(strip=True)
            elif a.get_text(strip=True):
                nome = a.get_text(" ", strip=True)
            if not nome or len(nome) < 3 or nome.startswith("!["):
                continue
            vistos.add(path)
            # marca vem do path: /products/{marca}/...
            marca = path.split("/")[2].replace("-", " ").title()
            # nome do produto costuma repetir a marca: "Lattafa Asad" → "Asad"
            nome_limpo = re.sub(rf"^{re.escape(marca)}\s+", "", nome, flags=re.I).strip()
            # preço "As low as $X" quando presente no card
            container = a.parent
            texto = container.get_text(" ", strip=True) if container else ""
            m = AS_LOW.search(texto) or AS_LOW.search(nome)
            img = a.select_one("img[src]")
            results.append(
                RawListing(
                    nome=nome_limpo or nome, marca=marca,
                    preco=float(m.group(1).replace(",", "")) if m else 0.0,
                    moeda="USD",
                    url_produto=f"{self.base_url}{path}",
                    mercado=self.mercado, fonte=self.fonte,
                    fonte_label=self.fonte_label,
                    imagem=img.get("src") if img else None,
                )
            )
        return results

    def _parse_product(self, html: str, url: str) -> RawListing | None:
        soup = BeautifulSoup(html, "lxml")
        h1 = soup.select_one("h1")
        if not h1:
            return None
        titulo = re.sub(r"\s+(Perfume|Cologne)$", "", h1.get_text(strip=True), flags=re.I)
        texto = soup.get_text("\n", strip=True)

        # tamanho e preço ficam em LINHAS separadas na página real:
        # "3.4 Oz - EDP (Unisex)" ... "$27.46". Associação linha a linha:
        precos: list[tuple[float, int | None, bool]] = []
        tamanho_atual: int | None = None
        eh_frasco = False  # EDP/EDT/Parfum (ignora Body Spray/Travel na escolha)
        for linha in texto.split("\n"):
            m_oz = OZ.search(linha)
            if m_oz:
                tamanho_atual = _oz_para_ml(float(m_oz.group(1)))
                eh_frasco = bool(
                    re.search(r"\b(EDP|EDT|Parfum|Toilette)\b", linha, re.I)
                ) and not re.search(r"\b(Body|Travel|Deodorant|Lotion|Gel)\b", linha, re.I)
            m_preco = PRECO.search(linha)
            if m_preco:
                preco_v = float(m_preco.group(1).replace(",", ""))
                if 3 <= preco_v <= 2000:
                    precos.append((preco_v, tamanho_atual, eh_frasco))
        # estratégia 2: preços fragmentados em spans ("$\n27\n.46")
        if not precos:
            colado = re.sub(r"\$\s*\n\s*", "$", texto)
            colado = re.sub(r"(\d)\s*\n\s*\.\s*\n?\s*(\d{2})\b", r"\1.\2", colado)
            tamanho_atual, eh_frasco = None, False
            for linha in colado.split("\n"):
                m_oz = OZ.search(linha)
                if m_oz:
                    tamanho_atual = _oz_para_ml(float(m_oz.group(1)))
                    eh_frasco = bool(
                        re.search(r"\b(EDP|EDT|Parfum|Toilette)\b", linha, re.I)
                    ) and not re.search(r"\b(Body|Travel|Deodorant|Lotion|Gel)\b", linha, re.I)
                m_preco = PRECO.search(linha)
                if m_preco:
                    v = float(m_preco.group(1).replace(",", ""))
                    if 3 <= v <= 2000:
                        precos.append((v, tamanho_atual, eh_frasco))

        # estratégia 3: JSON embutido (ld+json / estado inicial da página)
        if not precos:
            import json as _json

            for script in soup.select('script[type="application/ld+json"]'):
                try:
                    data = _json.loads(script.string or "")
                except Exception:
                    continue
                for item in data if isinstance(data, list) else [data]:
                    offers = item.get("offers") if isinstance(item, dict) else None
                    if not offers:
                        continue
                    for o in offers if isinstance(offers, list) else [offers]:
                        try:
                            v = float(str(o.get("price", "")).replace(",", ""))
                        except ValueError:
                            continue
                        if 3 <= v <= 2000:
                            nome_o = str(o.get("name", "")) + str(o.get("description", ""))
                            m_oz = OZ.search(nome_o)
                            ml_o = _oz_para_ml(float(m_oz.group(1))) if m_oz else None
                            frasco_o = not re.search(
                                r"\b(Body|Travel|Deodorant|Lotion|Gel)\b", nome_o, re.I
                            )
                            precos.append((v, ml_o, frasco_o))
            # último recurso: chaves "price" em qualquer script do HTML bruto
            if not precos:
                for m in re.finditer(
                    r'"(?:price|salePrice|listPrice|currentPrice)"\s*:\s*"?([\d,]+\.\d{2})', html
                ):
                    v = float(m.group(1).replace(",", ""))
                    if 3 <= v <= 2000:
                        precos.append((v, None, True))

        if not precos:
            return None
        # prioriza frasco EDP/EDT "cheio" (>=90ml); depois qualquer frasco; depois tudo
        cheios = [p for p in precos if p[2] and p[1] and p[1] >= 90]
        frascos = [p for p in precos if p[2]]
        preco, ml, _ = min(cheios or frascos or precos)
        if ml is None:
            m_oz_pagina = OZ.search(texto)
            ml = _oz_para_ml(float(m_oz_pagina.group(1))) if m_oz_pagina else None

        og_img = soup.select_one('meta[property="og:image"]')
        img_url = og_img.get("content") if og_img else None
        if img_url:
            # medium → large no CDN deles
            img_url = img_url.replace("/medium/", "/large/").replace("/small/", "/large/")
        from ..brands import separar_marca

        marca, nome = separar_marca(titulo)

        m_notas = NOTAS.search(texto)
        piramide = None
        if m_notas:
            piramide = {
                "topo": _split_notas(m_notas.group("topo")),
                "coracao": _split_notas(m_notas.group("coracao")),
                "fundo": _split_notas(m_notas.group("fundo")),
            }
        m_desc = re.search(rf"About {re.escape(titulo)}\n(.+?)(?:\n#|\nFAQ|\Z)", texto, re.S | re.I)
        descricao = re.sub(r"\s+", " ", m_desc.group(1)).strip()[:600] if m_desc else None

        return RawListing(
            nome=nome, marca=marca, preco=preco, moeda="USD",
            url_produto=url, mercado=self.mercado,
            fonte=self.fonte, fonte_label=self.fonte_label,
            tamanho_ml=ml,
            imagem=img_url,
            descricao=descricao, piramide=piramide,
        )


if __name__ == "__main__":
    # python -m app.adapters.fragrancex asad            → busca
    # python -m app.adapters.fragrancex byname Lattafa Khamrah → URL direta
    if len(sys.argv) >= 4 and sys.argv[1] == "byname":
        marca, nome = sys.argv[2], " ".join(sys.argv[3:])
        adapter = FragranceXAdapter()

        def slugify(s: str) -> str:
            s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
            return re.sub(r"-+", "-", s)

        marca_s, nome_s = slugify(marca), slugify(nome)
        candidatos = []
        for sufixo in ("perfume", "cologne"):
            candidatos.append(f"{adapter.base_url}/products/{marca_s}/{marca_s}-{nome_s}-{sufixo}")
            candidatos.append(f"{adapter.base_url}/products/{marca_s}/{nome_s}-{sufixo}")
        print(f"robots permite /products/? {adapter.can_fetch(candidatos[0])}")
        achou = None
        for url in candidatos:
            try:
                resp = adapter.get(url)
                info = f"HTTP {resp.status_code}, {len(resp.text)} bytes"
                r = adapter._parse_product(resp.text, url) if resp.status_code == 200 else None
                if r and r.preco > 0:
                    print(f"  OK    {url}  ({info}) → USD {r.preco:.2f} ({r.tamanho_ml}ml)")
                    achou = achou or r
                else:
                    print(f"  falha {url}  ({info}, parse={'ok' if r else 'nulo'})")
                    if resp.status_code == 200:
                        # autópsia da página que veio 200 mas não parseou
                        from bs4 import BeautifulSoup as _BS

                        _soup = _BS(resp.text, "lxml")
                        _texto = _soup.get_text("\n", strip=True)
                        _h1 = _soup.select_one("h1")
                        _cifras = PRECO.findall(_texto)
                        print(f"        h1: {_h1.get_text(strip=True)[:60] if _h1 else 'AUSENTE'}")
                        print(f"        preços no texto: {_cifras[:8]}")
                        _linhas_oz = [l for l in _texto.split(chr(10)) if OZ.search(l)][:4]
                        print(f"        linhas com Oz: {_linhas_oz}")
                        _json_precos = re.findall(
                            r'"(?:price|salePrice|listPrice|currentPrice)"\s*:\s*"?([\d,]+\.\d{2})',
                            resp.text,
                        )[:8]
                        print(f"        preços em JSON no HTML: {_json_precos}")
                        with open("debug_fx.html", "w", encoding="utf-8") as fh:
                            fh.write(resp.text)
                        print("        HTML salvo em debug_fx.html")
            except Exception as exc:
                print(f"  ERRO  {url}  → {type(exc).__name__}: {exc}")
        if achou and achou.piramide:
            print("pirâmide:", achou.piramide)
        if not achou:
            print("nada encontrado via URL direta")
    else:
        q = sys.argv[1] if len(sys.argv) > 1 else "asad"
        try:
            rs = FragranceXAdapter().search(q)
        except PermissionError as e:
            print("bloqueado por robots.txt:", e)
            rs = []
        for r in rs:
            print(f"USD {r.preco:>8.2f}  [{r.marca}] {r.nome}  {r.url_produto}")
