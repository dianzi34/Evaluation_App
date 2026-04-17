from pathlib import Path

from pydantic_settings import BaseSettings
from typing import List

# Load .env from backend directory so SECRET_KEY is consistent (e.g. under uvicorn --reload)
_BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
_ENV_FILE = _BACKEND_DIR / ".env"


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 240
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "https://frontend-nine-puce-62.vercel.app",
        "https://work-belly-bacterial-liz.trycloudflare.com",
    ]

    class Config:
        env_file = str(_ENV_FILE)


settings = Settings()

