"""Regression tests for environment, signing-secret, and CORS configuration."""

import secrets

import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import DEVELOPMENT_CORS_ORIGINS, Settings


@pytest.fixture(autouse=True)
def clear_security_environment(monkeypatch):
    for name in ("ENVIRONMENT", "JWT_SECRET", "CORS_ORIGINS"):
        monkeypatch.delenv(name, raising=False)


def test_development_uses_local_origins_without_a_signing_secret():
    settings = Settings(_env_file=None)

    assert settings.ENVIRONMENT == "development"
    assert settings.JWT_SECRET is None
    assert settings.CORS_ORIGINS == DEVELOPMENT_CORS_ORIGINS
    assert "*" not in settings.CORS_ORIGINS


def test_production_requires_explicit_secret_and_origins():
    with pytest.raises(ValidationError) as error:
        Settings(_env_file=None, ENVIRONMENT="production")

    message = str(error.value)
    assert "JWT_SECRET is required" in message
    assert "CORS_ORIGINS must be explicitly configured" in message


def test_production_accepts_a_strong_secret_and_exact_origins():
    settings = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        JWT_SECRET=secrets.token_urlsafe(32),
        CORS_ORIGINS=["https://schemesaathi.example/"],
    )

    assert settings.ENVIRONMENT == "production"
    assert settings.CORS_ORIGINS == ["https://schemesaathi.example"]


def test_weak_secret_is_rejected_without_echoing_it():
    weak_secret = "dev-only-secret"

    with pytest.raises(ValidationError) as error:
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            JWT_SECRET=weak_secret,
            CORS_ORIGINS=["https://schemesaathi.example"],
        )

    assert "JWT_SECRET must be at least 32 characters" in str(error.value)
    assert weak_secret not in str(error.value)


@pytest.mark.parametrize(
    "origins",
    [
        ["*"],
        ["https://*.example.com"],
        ["https://example.com/path"],
        ["ftp://example.com"],
        ["https://user:password@example.com"],
    ],
)
def test_invalid_cors_origins_are_rejected(origins):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, CORS_ORIGINS=origins)


def test_cors_middleware_allows_configured_origins_and_denies_others():
    settings = Settings(_env_file=None)
    app = FastAPI()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET"],
        allow_headers=["*"],
    )

    @app.get("/health")
    def health():
        return {"status": "ok"}

    client = TestClient(app)
    allowed = client.get("/health", headers={"Origin": "http://localhost:5173"})
    denied = client.get("/health", headers={"Origin": "https://untrusted.example"})

    assert allowed.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert allowed.headers["access-control-allow-credentials"] == "true"
    assert "access-control-allow-origin" not in denied.headers
