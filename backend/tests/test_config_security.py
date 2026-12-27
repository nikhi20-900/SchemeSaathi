"""Regression tests for environment-specific security configuration."""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from app.core.config import Settings


STRONG_SECRET = "x" * 48


def _settings(**overrides) -> Settings:
    values = {
        "_env_file": None,
        "ENVIRONMENT": "development",
        "JWT_SECRET": None,
        "CORS_ORIGINS": None,
    }
    values.update(overrides)
    return Settings(**values)


def test_development_uses_runtime_secret_and_local_origins():
    configured = _settings()

    assert isinstance(configured.JWT_SECRET, SecretStr)
    assert len(configured.JWT_SECRET.get_secret_value()) >= 32
    assert configured.CORS_ORIGINS == [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ]


def test_settings_load_origins_from_json_environment_variable(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("JWT_SECRET", STRONG_SECRET)
    monkeypatch.setenv("CORS_ORIGINS", '["https://app.example.com"]')

    configured = Settings(_env_file=None)

    assert configured.CORS_ORIGINS == ["https://app.example.com"]


@pytest.mark.parametrize(
    "settings_values",
    [
        {"JWT_SECRET": None, "CORS_ORIGINS": ["https://app.example.com"]},
        {"JWT_SECRET": "short", "CORS_ORIGINS": ["https://app.example.com"]},
        {"JWT_SECRET": "your-secret-placeholder", "CORS_ORIGINS": ["https://app.example.com"]},
        {"JWT_SECRET": STRONG_SECRET, "CORS_ORIGINS": None},
    ],
)
def test_production_rejects_missing_or_weak_security_configuration(settings_values):
    with pytest.raises(ValidationError):
        _settings(ENVIRONMENT="production", **settings_values)


@pytest.mark.parametrize(
    "origins",
    [
        ["*"],
        ["https://*"],
        ["https://app.example.com", "*"],
        ["https://app.example.com/path"],
        ["https://user:password@app.example.com"],
        ["https://app.example.com:invalid"],
        ["http://localhost:5173"],
        ["https://127.0.0.1:5173"],
    ],
)
def test_production_rejects_invalid_cors_origins(origins):
    with pytest.raises(ValidationError):
        _settings(
            ENVIRONMENT="production",
            JWT_SECRET=STRONG_SECRET,
            CORS_ORIGINS=origins,
        )


def test_credentialed_cors_only_allows_configured_origin():
    configured = _settings(
        ENVIRONMENT="production",
        JWT_SECRET=STRONG_SECRET,
        CORS_ORIGINS=["https://app.example.com"],
    )
    app = FastAPI()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=configured.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/probe")
    def probe():
        return {"ok": True}

    client = TestClient(app)
    allowed = client.get("/probe", headers={"Origin": "https://app.example.com"})
    denied = client.get("/probe", headers={"Origin": "https://attacker.example.com"})

    assert allowed.headers["access-control-allow-origin"] == "https://app.example.com"
    assert allowed.headers["access-control-allow-credentials"] == "true"
    assert "access-control-allow-origin" not in denied.headers


def test_validation_error_does_not_reveal_weak_jwt_secret():
    weak_secret = "short-test-secret-value"

    with pytest.raises(ValidationError) as error:
        _settings(
            ENVIRONMENT="production",
            JWT_SECRET=weak_secret,
            CORS_ORIGINS=["https://app.example.com"],
        )

    assert weak_secret not in str(error.value)
