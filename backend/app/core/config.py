from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "SOCH TAK – ಸೋಚ್ ಟಕ್"
    APP_ENV: str = "development"
    DEBUG: bool = True
    DEMO_MODE: bool = True

    SECRET_KEY: str = "fnn-24x7-dev-secret-change-in-production-32chars-min"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    DATABASE_URL: str = "sqlite:///./fnn_local.db"

    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"
    USE_CELERY_WORKER: bool = False

    STORAGE_BACKEND: str = "local"
    LOCAL_STORAGE_DIR: str = "./storage"
    MEDIA_SIGNING_SECRET: str = "fnn-24x7-media-signing-secret-dev"
    MAX_UPLOAD_IMAGE_MB: int = 15
    MAX_UPLOAD_VIDEO_MB: int = 150
    MAX_RECORDING_MB: int = 250

    S3_ENDPOINT_URL: str = ""
    S3_BUCKET_NAME: str = "fnn-24x7-media"
    S3_REGION: str = "us-east-1"
    S3_ACCESS_KEY_ID: str = ""
    S3_SECRET_ACCESS_KEY: str = ""
    S3_SIGNED_URL_EXPIRY_SECONDS: int = 3600

    AI_PROVIDER: str = "unconfigured"
    AI_API_KEY: str = ""
    AI_MODEL: str = "gpt-4o-mini"
    AI_BASE_URL: str = ""

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "newsroom@fnn24x7.local"

    FFMPEG_PATH: str = ""
    FFPROBE_PATH: str = ""
    REMOTION_DIR: str = "../video-engine/remotion"
    ENABLE_REMOTION_GRAPHICS: bool = True
    DEFAULT_RENDER_PROFILE: str = "preview"

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def storage_root(self) -> Path:
        p = Path(self.LOCAL_STORAGE_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p.resolve()

    @property
    def is_ai_configured(self) -> bool:
        return bool(self.AI_API_KEY and self.AI_PROVIDER not in ("", "unconfigured", "none"))


@lru_cache
def get_settings() -> Settings:
    return Settings()
