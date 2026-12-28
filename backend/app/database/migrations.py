"""Run the identity schema migration and baseline existing installations."""

from __future__ import annotations

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect

from app.core.config import settings


def upgrade_database(target_engine: Engine) -> None:
    backend_root = Path(__file__).resolve().parents[2]
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "migrations"))
    config.attributes["database_url"] = target_engine.url.render_as_string(hide_password=False)

    tables = set(inspect(target_engine).get_table_names())
    if {"profiles", "documents"}.issubset(tables) and "alembic_version" not in tables:
        command.stamp(config, "0001_initial_schema")

    command.upgrade(config, "head")
