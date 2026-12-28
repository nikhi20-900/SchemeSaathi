"""Validated application configuration for local, preview, and production environments."""

from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEVELOPMENT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:3000",
]
DEPLOYED_ENVIRONMENTS = {"staging", "production"}
WEAK_JWT_SECRETS = {
    "changeme",
    "change-me",
    "your-secret-key-here",
    "secret",
    "password",
    "development",
    "development-secret",
}


class Settings(BaseSettings):
    PROJECT_NAME: str = "SchemeSaathi"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"
    GEMINI_API_KEY: str = ""
    DATABASE_URL: str = "sqlite:///./schemesaathi.db"
    JWT_SECRET: SecretStr | None = None
    ENVIRONMENT: str = "development"
    CORS_ORIGINS: list[str] = Field(default_factory=list)
    ANONYMOUS_SESSION_TTL_DAYS: int = Field(default=30, ge=1, le=365)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_ignore_empty=True,
        extra="allow",
    )

    @field_validator("ENVIRONMENT", mode="before")
    @classmethod
    def normalize_environment(cls, value: object) -> str:
        environment = str(value).strip().lower()
        if environment not in {"development", "test", "staging", "production"}:
            raise ValueError("ENVIRONMENT must be development, test, staging, or production")
        return environment

    @field_validator("JWT_SECRET", mode="before")
    @classmethod
    def blank_secret_is_missing(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip() or None
        return value

    @field_validator("CORS_ORIGINS")
    @classmethod
    def validate_cors_origins(cls, origins: list[str]) -> list[str]:
        normalized: list[str] = []
        for origin in origins:
            if not isinstance(origin, str):
                raise ValueError("CORS_ORIGINS entries must be origin strings")
            origin = origin.strip()
            if not origin or "*" in origin:
                raise ValueError("CORS_ORIGINS must contain explicit origins; wildcard origins are not allowed")

            parsed = urlsplit(origin)
            try:
                parsed.port
            except ValueError as exc:
                raise ValueError("CORS_ORIGINS contains an invalid origin") from exc

            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.hostname
                or parsed.username is not None
                or parsed.password is not None
                or parsed.path not in {"", "/"}
                or parsed.query
                or parsed.fragment
                or any(character.isspace() for character in origin)
            ):
                raise ValueError("CORS_ORIGINS entries must be plain http:// or https:// origins")

            normalized.append(origin.rstrip("/"))

        return list(dict.fromkeys(normalized))

    @model_validator(mode="after")
    def validate_environment_configuration(self) -> "Settings":
        errors: list[str] = []
        if not self.CORS_ORIGINS:
            if self.ENVIRONMENT in DEPLOYED_ENVIRONMENTS:
                errors.append("CORS_ORIGINS must be explicitly configured in staging and production")
            else:
                self.CORS_ORIGINS = DEVELOPMENT_CORS_ORIGINS.copy()

        secret = self.JWT_SECRET.get_secret_value() if self.JWT_SECRET else None
        if secret:
            if (
                len(secret) < 32
                or secret.lower() in WEAK_JWT_SECRETS
                or len(set(secret)) < 12
            ):
                errors.append("JWT_SECRET must be at least 32 characters and not a weak or placeholder value")
        elif self.ENVIRONMENT in DEPLOYED_ENVIRONMENTS:
            errors.append("JWT_SECRET is required in staging and production")

        if errors:
            raise ValueError("; ".join(errors))
        return self

    @property
    def is_deployed(self) -> bool:
        return self.ENVIRONMENT in DEPLOYED_ENVIRONMENTS


settings = Settings()
