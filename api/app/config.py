from pathlib import Path

from pydantic_settings import BaseSettings

# banco SQLite sempre na pasta api/, não importa de onde o comando rode
_API_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    database_url: str = f"sqlite:///{(_API_DIR / 'atomizer.db').as_posix()}"  # fallback local sem Docker
    redis_url: str = "redis://localhost:6379/0"
    meili_url: str = "http://localhost:7700"
    meili_key: str = ""
    usd_brl: float = 5.42  # cotação fallback; em produção, buscar de API de câmbio
    scrape_interval_hours: int = 6
    # UA de navegador: muitos varejos recusam UA de bot com 403.
    # O respeito a robots.txt e o rate limit por domínio continuam ativos.
    user_agent: str = (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
    rate_limit_seconds: float = 1.5  # intervalo mínimo entre requests por domínio

    class Config:
        env_file = ".env"


settings = Settings()
