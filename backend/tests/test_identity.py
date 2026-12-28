"""Authentication and ownership-isolation regression tests."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.api import documents as documents_api
from app.core.security import hash_session_token
from app.database.connection import Base, get_db
from app.database.migrations import upgrade_database
from app.database.seed import seed_database
from app.main import app
from app.models import AnonymousSession, Document, SchemeChunk, UserProfile
from app.services.document_service import DocumentService

BACKEND_ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def identity_client(tmp_path, monkeypatch):
    database_url = f"sqlite:///{(tmp_path / 'identity.db').as_posix()}"
    engine = create_engine(database_url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    test_session = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    def override_get_db():
        db = test_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(documents_api, "UPLOAD_DIR", tmp_path / "uploads")
    with TestClient(app) as client:
        yield client, test_session
    app.dependency_overrides.clear()
    engine.dispose()


def _new_session(client: TestClient) -> str:
    response = client.post("/api/auth/session")
    assert response.status_code == 200
    assert response.json()["status"] == "created"
    return client.cookies.get("schemesaathi_session")


def test_protected_routes_reject_missing_and_invalid_credentials(identity_client):
    client, _ = identity_client

    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/documents/99").status_code == 401
    assert client.post("/api/documents/99/verify").status_code == 401

    client.cookies.set("schemesaathi_session", "not-a-valid-session")
    assert client.get("/api/profile").status_code == 401
    assert client.get("/api/documents").status_code == 401


def test_session_cookie_is_httponly_and_only_hash_is_stored(identity_client):
    client, test_session = identity_client
    response = client.post("/api/auth/session")

    assert response.status_code == 200
    assert "httponly" in response.headers["set-cookie"].lower()
    raw_token = client.cookies.get("schemesaathi_session")
    assert raw_token

    with test_session() as db:
        stored = db.execute(select(AnonymousSession)).scalar_one()
        assert stored.token_hash == hash_session_token(raw_token)
        assert raw_token not in stored.token_hash


def test_expired_and_revoked_sessions_cannot_access_profile(identity_client):
    client, test_session = identity_client
    _new_session(client)

    with test_session() as db:
        stored = db.execute(select(AnonymousSession)).scalar_one()
        stored.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()

    assert client.get("/api/profile").status_code == 401

    renewed = client.post("/api/auth/session")
    assert renewed.status_code == 200
    assert renewed.json()["status"] == "created"
    assert client.delete("/api/auth/session").json()["status"] == "signed_out"
    assert client.get("/api/profile").status_code == 401


def test_profiles_and_documents_are_isolated_by_session(identity_client, monkeypatch):
    client_a, test_session = identity_client
    token_a = _new_session(client_a)

    saved = client_a.post(
        "/api/profile",
        json={
            "name": "Citizen A",
            "age": 24,
            "state": "Karnataka",
            "education": "Undergraduate",
            "course": "BCA",
            "annual_income": 200000,
            "student_status": True,
            "category": "2A",
        },
    )
    assert saved.status_code == 200
    profile_id = saved.json()["id"]
    assert client_a.get("/api/profile").json()["name"] == "Citizen A"

    result = {
        "verification_status": "NEEDS_REVIEW",
        "document_type": "image",
        "extracted_data": {"name": "Citizen A"},
        "profile_comparison": [],
        "summary": "Review required.",
        "ocr_text": "",
    }
    monkeypatch.setattr(
        DocumentService,
        "process_document",
        classmethod(lambda cls, file_path, profile_data: result),
    )
    uploaded = client_a.post(
        "/api/documents/upload",
        files={"file": ("certificate.png", b"image bytes", "image/png")},
    )
    assert uploaded.status_code == 200
    document_id = uploaded.json()["document_id"]

    client_b = TestClient(app)
    token_b = _new_session(client_b)
    assert token_a != token_b
    assert client_b.get("/api/profile").json().get("name") is None
    assert client_b.post("/api/profile", json={"name": "Citizen B"}).json()["name"] == "Citizen B"
    assert client_a.get("/api/profile").json()["name"] == "Citizen A"
    assert client_b.get("/api/documents").json()["documents"] == []
    assert client_b.get(f"/api/documents/{document_id}").status_code == 404
    assert client_b.post(f"/api/documents/{document_id}/verify").status_code == 404
    assert client_a.get("/api/documents").json()["documents"][0]["document_id"] == document_id
    assert client_a.get(f"/api/documents/{document_id}").status_code == 200

    with test_session() as db:
        profile = db.get(UserProfile, profile_id)
        document = db.get(Document, int(document_id))
        session_a = db.execute(
            select(AnonymousSession).where(
                AnonymousSession.token_hash == hash_session_token(token_a)
            )
        ).scalar_one()
        assert profile is not None and profile.user_id == session_a.user_id
        assert document is not None and document.user_id == session_a.user_id

    client_b.close()


def test_authenticated_mutations_reject_unapproved_origin(identity_client):
    client, _ = identity_client
    _new_session(client)

    response = client.post(
        "/api/profile",
        json={"name": "Cross-origin attempt"},
        headers={"Origin": "https://attacker.example"},
    )

    assert response.status_code == 403


def test_database_rejects_profiles_and_uploads_without_owners(identity_client):
    _, test_session = identity_client

    with test_session() as db:
        db.add(UserProfile(name="Unowned"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()

        db.add(Document(document_type="Unowned upload", required=False))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()


def test_reference_seed_does_not_create_a_personal_profile(identity_client):
    _, test_session = identity_client
    with test_session() as db:
        db.add(SchemeChunk(content="seed guard", chunk_index=0))
        db.commit()

        seed_database(db)

        assert db.execute(select(UserProfile)).scalars().all() == []


def _alembic_config(database_url: str) -> Config:
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "migrations"))
    config.attributes["database_url"] = database_url
    return config


def test_legacy_database_migration_preserves_records_and_assigns_owners(tmp_path):
    db_file = tmp_path / "legacy.db"
    database_url = f"sqlite:///{db_file.as_posix()}"
    config = _alembic_config(database_url)
    command.upgrade(config, "0001_initial_schema")

    legacy_engine = create_engine(database_url)
    with legacy_engine.begin() as connection:
        profile_id = connection.execute(
            text(
                "INSERT INTO profiles "
                "(name, age, state, education, course, annual_income, student_status, category) "
                "VALUES ('Legacy citizen', 30, 'Karnataka', 'Graduate', 'BCA', 100000, 1, '2A')"
            )
        ).lastrowid
        document_id = connection.execute(
            text(
                "INSERT INTO documents (profile_id, document_type, required, verification_status) "
                "VALUES (:profile_id, 'Income Certificate', 0, 'VERIFIED')"
            ),
            {"profile_id": profile_id},
        ).lastrowid
        orphan_document_id = connection.execute(
            text(
                "INSERT INTO documents (document_type, required, verification_status) "
                "VALUES ('Orphan upload', 0, 'NEEDS_REVIEW')"
            )
        ).lastrowid
        required_document_id = connection.execute(
            text(
                "INSERT INTO documents (document_type, required, verification_status) "
                "VALUES ('Required template', 1, 'REQUIRED')"
            )
        ).lastrowid
        connection.execute(text("DROP TABLE alembic_version"))
    legacy_engine.dispose()

    legacy_engine = create_engine(database_url)
    try:
        upgrade_database(legacy_engine)
        with legacy_engine.connect() as connection:
            migrated_profile = connection.execute(
                text("SELECT name, user_id FROM profiles WHERE id = :id"),
                {"id": profile_id},
            ).one()
            migrated_document = connection.execute(
                text("SELECT document_type, user_id FROM documents WHERE id = :id"),
                {"id": document_id},
            ).one()
            orphan_document = connection.execute(
                text("SELECT user_id FROM documents WHERE id = :id"),
                {"id": orphan_document_id},
            ).one()
            required_document = connection.execute(
                text("SELECT user_id FROM documents WHERE id = :id"),
                {"id": required_document_id},
            ).one()
            legacy_user = connection.execute(
                text("SELECT is_legacy FROM users WHERE id = :id"),
                {"id": migrated_profile.user_id},
            ).scalar_one()

        assert migrated_profile.name == "Legacy citizen"
        assert migrated_document.document_type == "Income Certificate"
        assert migrated_document.user_id == migrated_profile.user_id
        assert orphan_document.user_id is not None
        assert orphan_document.user_id != migrated_profile.user_id
        assert required_document.user_id is None
        assert legacy_user == 1

        with pytest.raises(IntegrityError):
            with legacy_engine.begin() as connection:
                connection.execute(
                    text(
                        "INSERT INTO profiles "
                        "(name, age, state, education, course, annual_income, student_status, category) "
                        "VALUES ('Unowned', 18, 'Karnataka', 'Graduate', 'BCA', 10000, 1, '2A')"
                    )
                )
    finally:
        legacy_engine.dispose()
