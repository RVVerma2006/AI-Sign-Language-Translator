"""Application configuration loaded from environment variables."""

from functools import lru_cache
import json
from pathlib import Path
from typing import Annotated, List, Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from sqlalchemy.engine import URL

BACKEND_ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Runtime settings for the FastAPI backend."""

    app_name: str = "AI Sign Language Translator"
    app_version: str = "0.1.0"
    debug: bool = True
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: Annotated[List[str], NoDecode] = ["http://localhost:5173"]
    model_dir: str = "models"
    static_model_filename: str = "isl_alphabet_model.keras"
    static_labels_filename: str = "class_labels.json"
    static_metadata_filename: str = "model_metadata.json"
    dynamic_model_filename: str = "dynamic_sign_classifier.keras"
    dynamic_labels_filename: str = "dynamic_sign_labels.json"
    recognition_confidence_threshold: float = 0.85
    smoothing_window_size: int = 5
    smoothing_min_consensus: int = 3
    repeat_release_frames: int = 3

    # Database configuration (supports local MySQL or cloud DATABASE_URL)
    database_url: Optional[str] = None
    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_user: str = "root"
    mysql_password: str = ""
    mysql_database: str = "ai_sign_translator"
    mysql_ssl: bool = False

    # Authentication / JWT settings
    jwt_secret_key: str = "change-me-in-env-before-production"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60
    reset_code_expire_minutes: int = 15

    # SMTP / Email delivery settings (e.g., Gmail SMTP with App Password)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_from_name: str = "AI Sign Language Translator"

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | List[str]) -> List[str]:
        """Support comma-separated or JSON-array CORS origins in environment variables."""
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("["):
                parsed = json.loads(stripped)
                if isinstance(parsed, list):
                    return [str(origin).strip() for origin in parsed if str(origin).strip()]
            return [origin.strip() for origin in stripped.split(",") if origin.strip()]
        return value

    @property
    def resolved_database_url(self) -> str | URL:
        """Build a SQLAlchemy URL from DATABASE_URL (Supabase/PostgreSQL/MySQL) or MYSQL_* fields."""
        if self.database_url and self.database_url.strip():
            raw = self.database_url.strip()
            if raw.startswith("postgres://"):
                return "postgresql+psycopg2://" + raw[len("postgres://") :]
            if raw.startswith("postgresql://"):
                return "postgresql+psycopg2://" + raw[len("postgresql://") :]
            if raw.startswith("mysql://"):
                return "mysql+pymysql://" + raw[len("mysql://") :]
            return raw
        return URL.create(
            drivername="mysql+pymysql",
            username=self.mysql_user,
            password=self.mysql_password,
            host=self.mysql_host,
            port=self.mysql_port,
            database=self.mysql_database,
            query={"charset": "utf8mb4"},
        )


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
