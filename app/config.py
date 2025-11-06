"""Configuration loader for the attachment service."""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import List, Optional, Tuple

from pydantic import BaseModel, Field, validator


class ConfigError(RuntimeError):
    """Raised when the application configuration is invalid."""


class AppConfig(BaseModel):
    """Strongly-typed application configuration."""

    nas_path: str = Field(default=r"\\NAS\\notes-attachments", description="Base NAS path for storing attachments")
    thumbnail_subdir: str = Field(default="thumbnails", description="Subdirectory for generated thumbnails")
    max_attachment_size_mb: int = Field(default=50, description="Maximum attachment size in megabytes")
    bind_address: str = Field(default="0.0.0.0:8000", description="Server bind address in host:port format")
    cors_origins: List[str] = Field(default_factory=list, description="List of allowed CORS origins")

    @validator("thumbnail_subdir")
    def validate_thumbnail_subdir(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("thumbnail_subdir cannot be empty")
        if any(sep in value for sep in ("/", "\\")):
            raise ValueError("thumbnail_subdir must not contain path separators")
        return value

    @validator("max_attachment_size_mb")
    def validate_max_attachment_size(cls, value: int) -> int:
        if value <= 0:
            raise ValueError("max_attachment_size_mb must be greater than zero")
        if value > 1024:
            raise ValueError("max_attachment_size_mb must be less than or equal to 1024")
        return value

    @validator("bind_address")
    def validate_bind_address(cls, value: str) -> str:
        if ":" not in value:
            raise ValueError("bind_address must be in 'host:port' format")
        host, port_str = value.rsplit(":", 1)
        host = host.strip()
        if not host:
            raise ValueError("bind_address must include a host")
        try:
            port = int(port_str)
        except ValueError as exc:  # pragma: no cover - defensive programming
            raise ValueError("bind_address port must be an integer") from exc
        if port <= 0 or port > 65535:
            raise ValueError("bind_address port must be between 1 and 65535")
        return f"{host}:{port}"

    @property
    def max_attachment_size_bytes(self) -> int:
        return self.max_attachment_size_mb * 1024 * 1024

    @property
    def nas_base_path(self) -> Path:
        return Path(self.nas_path)

    @property
    def bind_host_port(self) -> Tuple[str, int]:
        host, port = self.bind_address.rsplit(":", 1)
        return host, int(port)


PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _read_config_file(path: Path) -> dict:
    try:
        with path.open("r", encoding="utf-8") as config_file:
            return json.load(config_file)
    except json.JSONDecodeError as exc:  # pragma: no cover - configuration issue
        raise ConfigError(f"Configuration file '{path}' is not valid JSON") from exc
    except OSError as exc:  # pragma: no cover - configuration issue
        raise ConfigError(f"Unable to read configuration file '{path}'") from exc


def load_config(config_path: Optional[str] = None) -> AppConfig:
    """Load the application configuration from JSON, falling back to defaults."""

    candidate_paths = []
    if config_path:
        candidate_paths.append(Path(config_path))
    else:
        env_path = os.getenv("ATTACHMENTS_CONFIG_PATH")
        if env_path:
            candidate_paths.append(Path(env_path))
        candidate_paths.append(PROJECT_ROOT / "config.json")

    for path in candidate_paths:
        if path and path.exists():
            data = _read_config_file(path)
            return AppConfig(**data)

    return AppConfig()


settings = load_config()
