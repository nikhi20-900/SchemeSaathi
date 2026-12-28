"""Anonymous session creation and revocation endpoints."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.dependencies import SESSION_COOKIE_NAME, find_session_user
from app.core.config import settings
from app.core.security import create_session_token, hash_session_token
from app.database.connection import get_db
from app.models import AnonymousSession, User

router = APIRouter(prefix="/auth", tags=["authentication"])


def _set_session_cookie(response: Response, token: str, expires_at: datetime) -> None:
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    remaining_seconds = max(
        0,
        int((expires_at - datetime.now(timezone.utc)).total_seconds()),
    )
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.is_deployed,
        samesite="strict",
        max_age=remaining_seconds,
        expires=int(expires_at.timestamp()),
        path=settings.API_V1_STR,
    )


@router.post("/session")
def create_or_resume_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    token = request.cookies.get(SESSION_COOKIE_NAME)
    existing = find_session_user(token, db)
    if existing is not None:
        _set_session_cookie(response, token, existing[0].expires_at)
        return {"status": "active", "expires_at": existing[0].expires_at}

    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.ANONYMOUS_SESSION_TTL_DAYS)
    token = create_session_token()
    user = User()
    db.add(user)
    db.flush()
    db.add(
        AnonymousSession(
            user_id=user.id,
            token_hash=hash_session_token(token),
            expires_at=expires_at,
        )
    )
    db.commit()

    _set_session_cookie(response, token, expires_at)
    return {"status": "created", "expires_at": expires_at}


@router.delete("/session")
def revoke_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if token:
        existing = find_session_user(token, db)
        if existing is not None:
            existing[0].revoked_at = datetime.now(timezone.utc)
            db.commit()

    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path=settings.API_V1_STR,
        secure=settings.is_deployed,
        httponly=True,
        samesite="strict",
    )
    return {"status": "signed_out"}
