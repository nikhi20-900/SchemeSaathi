"""Application settings with environment-specific security validation."""

from __future__ import annotations

import secrets
from typing import Literal
from urllib.parse import urlparse

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "SchemeSaathi"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"
    GEMINI_API_KEY: str = ""
    DATABASE_URL: str = "sqlite:///./schemesaathi.db"
    JWT_SECRET: SecretStr | None = None
    ENVIRONMENT: Literal["development", "staging", "production", "test"] = "development"
    CORS_ORIGINS: list[str] | None = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_ignore_empty=True,
        extra="allow",
    )

    @field_validator("CORS_ORIGINS")
    @classmethod
    def validate_cors_origins(cls, origins: list[str] | None) -> list[str] | None:
        if origins is None:
            return None

        normalized: list[str] = []
        for origin in origins:
            origin = origin.strip().rstrip("/")
            if not origin:
                continue
            if origin == "*":
                raise ValueError("CORS_ORIGINS cannot contain '*'; list each origin explicitly.")

            parsed = urlparse(origin)
            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.netloc
                or parsed.hostname is None
                or "*" in parsed.netloc
            ):
                raise ValueError("CORS origins must be absolute HTTP(S) URLs.")
            try:
                parsed.port
            except ValueError as exc:
                raise ValueError("CORS origins must use a valid port.") from exc
            if parsed.username or parsed.password or parsed.query or parsed.fragment:
                raise ValueError("CORS origins cannot contain credentials, query strings, or fragments.")
            if parsed.path:
                raise ValueError("CORS origins must not include a path.")

            normalized.append(origin)

        return list(dict.fromkeys(normalized)) or None

    @model_validator(mode="after")
    def validate_security_settings(self) -> Settings:
        secret = self.JWT_SECRET.get_secret_value().strip() if self.JWT_SECRET else ""
        secret_lower = secret.lower()
        weak_secret = (
            secret_lower in {"change-me", "secret", "jwt-secret"}
            or any(marker in secret_lower for marker in ("change-me", "your-secret", "placeholder"))
            or (secret and len(secret) < 32)
        )
        if weak_secret:
            secret = ""

        if self.ENVIRONMENT in {"production", "staging"}:
            if not secret:
                raise ValueError(
                    "JWT_SECRET is required in production/staging and must be a strong random value of at least 32 characters."
                )
            if not self.CORS_ORIGINS:
                raise ValueError(
                    "CORS_ORIGINS is required in production/staging and must list explicit HTTPS origins."
                )

            for origin in self.CORS_ORIGINS:
                parsed = urlparse(origin)
                if parsed.scheme != "https":
                    raise ValueError("Production and staging CORS origins must use HTTPS.")
                if (parsed.hostname or "").lower() in {"localhost", "127.0.0.1", "::1"}:
                    raise ValueError("Production and staging CORS origins cannot use loopback hosts.")
        else:
            if not secret:
                secret = secrets.token_urlsafe(32)
            if self.CORS_ORIGINS is None:
                self.CORS_ORIGINS = [
                    "http://localhost:5173",
                    "http://localhost:3000",
                    "http://127.0.0.1:5173",
                    "http://127.0.0.1:3000",
                ]

        self.JWT_SECRET = SecretStr(secret)
        return self


settings = Settings()
