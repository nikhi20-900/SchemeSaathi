"""Shared API dependencies for authenticated anonymous sessions."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_session_token
from app.database.connection import get_db
from app.models import AnonymousSession, User


SESSION_COOKIE_NAME = "schemesaathi_session"


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def find_session_user(token: str | None, db: Session) -> tuple[AnonymousSession, User] | None:
    if not token:
        return None

    session = db.execute(
        select(AnonymousSession).where(
            AnonymousSession.token_hash == hash_session_token(token),
            AnonymousSession.revoked_at.is_(None),
        )
    ).scalar_one_or_none()
    if session is None or _as_utc(session.expires_at) <= datetime.now(timezone.utc):
        return None

    user = db.get(User, session.user_id)
    return (session, user) if user is not None else None


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    authenticated = find_session_user(request.cookies.get(SESSION_COOKIE_NAME), db)
    if authenticated is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A valid anonymous session is required.",
            headers={"WWW-Authenticate": "Cookie"},
        )

    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin and origin.rstrip("/") not in settings.CORS_ORIGINS:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Request origin is not allowed.",
            )

    return authenticated[1]
