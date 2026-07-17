from pydantic import BaseModel


class ListingOut(BaseModel):
    fonte: str
    fonte_label: str
    mercado: str
    preco_atual: float
    moeda: str
    preco_convertido_brl: float
    url_produto: str
    disponivel: bool

    model_config = {"from_attributes": True}


class VerdictOut(BaseModel):
    verdict: str
    preco_minimo: float
    media_90d: float
    minima_historica: float
    desconto_vs_media: float
    z_score: float
    fonte_mais_barata: str
    explicacao: str


class PerfumeOut(BaseModel):
    slug: str
    nome: str
    marca: str
    ano_lancamento: int | None
    perfumista: str | None
    genero: str | None
    concentracao: str | None
    tamanho_ml: int | None
    descricao: str | None
    historia: str | None
    imagem: str | None
    piramide: dict | None
    listings: list[ListingOut] = []
    veredito: VerdictOut | None = None

    model_config = {"from_attributes": True}


class PricePointOut(BaseModel):
    coletado_em: str
    preco_brl: float
