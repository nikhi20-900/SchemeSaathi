# Anonymous sessions and citizen data ownership

SchemeSaathi uses a **secure anonymous session**, not account login. The first
profile or document request creates a session through `POST /api/auth/session`.
The backend issues a random opaque credential in an `HttpOnly`, `SameSite=Strict`
cookie; deployed environments also set `Secure`. The credential is never
returned in JSON, and only its SHA-256 hash is stored in the database. Sessions
expire after `ANONYMOUS_SESSION_TTL_DAYS` (30 days by default). `DELETE
/api/auth/session` revokes the current session.

Profile and uploaded-document endpoints require a valid session. Every profile
and uploaded document belongs to its owning user; required-document definitions
remain shared reference data and contain no citizen uploads. A new anonymous
session does not inherit another session's profile or documents.

There is no account recovery. Clearing site cookies or allowing the session to
expire ends the visitor's access to that anonymous profile. Existing data is
retained in the database; it is not reassigned to another visitor.

## Existing database transition

On startup, the backend detects a pre-Alembic database, stamps the legacy schema
baseline, and applies the identity migration. Existing profile rows are
preserved and assigned to separate legacy users; uploaded documents follow the
owner of their profile. Orphaned uploaded documents are preserved under a
separate legacy user. Required-document definitions remain unowned and shared.
Legacy users receive no session credential, so a new visitor cannot access old
demo or citizen data. Back up the database before deployment and use a trusted
database administrator to export or dispose of legacy data as required.

The old automatically seeded “Nikhil Kumar” profile is no longer created by the
backend. Reference schemes and required-document definitions continue to seed;
new profiles are created only when that session submits profile details.
