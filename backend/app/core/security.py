"""Opaque credentials for anonymous user sessions."""

from __future__ import annotations

import hashlib
import secrets


def create_session_token() -> str:
    """Create a high-entropy credential that is safe to send only in a cookie."""
    return secrets.token_urlsafe(32)


def hash_session_token(token: str) -> str:
    """Return the one-way lookup key stored in the database."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
