"""Application configuration loaded from environment variables."""

from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the FastAPI backend."""

    app_name: str = "AI Sign Language Translator"
    app_version: str = "0.1.0"
    debug: bool = True
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: List[str] = ["http://localhost:5173"]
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

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | List[str]) -> List[str]:
        """Support comma-separated CORS origins in environment variables."""
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
