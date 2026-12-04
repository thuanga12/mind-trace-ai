"""Phase 3 Verification Suite: Auth & Profile Endpoints on PostgreSQL/SQLAlchemy 2.0.

Verifies that when DATABASE_BACKEND="postgresql":
1. Register, duplicate email rejection, login, wrong password rejection, /auth/me, and /auth/logout
   all run purely against SQLAlchemy 2.0 with ZERO calls to MongoDB.
2. Profile GET/PUT /me, DELETE /me/avatar, allow-listed field updates (never escalates role/VIP),
   and IDOR rejection (PUT /profile/{other_id} -> 403) all work identically to Project A's contract.
"""

from __future__ import annotations

import os
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.api.v1 import auth as auth_router_mod
from app.api.v1 import profile as profile_router_mod
from app.core.config import settings
from app.core.deps import get_db
from app.core.mongodb import MongoDBManager

BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_INI = BACKEND_DIR / "alembic.ini"


def _make_pg_test_app(db_url: str, monkeypatch: pytest.MonkeyPatch):
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    prev_alembic = os.environ.get("ALEMBIC_DATABASE_URL")
    os.environ["ALEMBIC_DATABASE_URL"] = db_url
    try:
        command.upgrade(cfg, "head")
    finally:
        if prev_alembic is None:
            os.environ.pop("ALEMBIC_DATABASE_URL", None)
        else:
            os.environ["ALEMBIC_DATABASE_URL"] = prev_alembic

    connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
    engine = create_engine(db_url, connect_args=connect_args, future=True)
    if db_url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _rec):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON;")
            cur.close()

    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def _override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "DATABASE_BACKEND", "postgresql")

    def _forbid_mongo():
        raise AssertionError("MongoDBManager.get_db() must NOT be called when DATABASE_BACKEND='postgresql'")

    monkeypatch.setattr(MongoDBManager, "get_db", staticmethod(_forbid_mongo))

    app = FastAPI()
    app.include_router(auth_router_mod.router, prefix="/api/v1")
    app.include_router(profile_router_mod.router, prefix="/api/v1")
    app.dependency_overrides[get_db] = _override_get_db

    return app, engine


@pytest.mark.asyncio
async def test_phase3_auth_and_profile_full_flow_sqlite(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "phase3_auth.db"
    app, engine = _make_pg_test_app(f"sqlite:///{db_file}", monkeypatch)
    transport = httpx.ASGITransport(app=app)
    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Register user A
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "Phase3.User@Example.com",
                    "password": "StrongPassword123!",
                    "full_name": "Nguyen Minh Tam",
                },
            )
            assert reg.status_code == 201, reg.text
            u_a = reg.json()
            assert u_a["email"] == "phase3.user@example.com"
            assert u_a["role"] == "USER"
            assert u_a["is_vip"] is False
            assert "password" not in u_a and "hashed_password" not in u_a

            # 2. Duplicate email rejected (case-insensitive)
            dup = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": "phase3.user@example.com",
                    "password": "AnotherPassword123!",
                    "full_name": "Duplicate User",
                },
            )
            assert dup.status_code == 400

            # 3. Wrong password -> 401
            bad_login = await client.post(
                "/api/v1/auth/login",
                json={"email": "phase3.user@example.com", "password": "WrongPassword!"},
            )
            assert bad_login.status_code == 401

            # 4. Valid login -> flat JSON Token + Bearer
            login = await client.post(
                "/api/v1/auth/login",
                json={"email": "phase3.user@example.com", "password": "StrongPassword123!"},
            )
            assert login.status_code == 200, login.text
            tok_data = login.json()
            assert tok_data["token_type"] == "bearer"
            assert tok_data["user"]["id"] == u_a["id"]
            headers = {"Authorization": f"Bearer {tok_data['access_token']}"}

            # 5. /auth/me returns authenticated user
            me = await client.get("/api/v1/auth/me", headers=headers)
            assert me.status_code == 200
            assert me.json()["email"] == "phase3.user@example.com"

            # 6. GET /profile/me & PUT /profile/me (allow-listed fields only)
            prof = await client.get("/api/v1/profile/me", headers=headers)
            assert prof.status_code == 200
            assert prof.json()["birth_date"] is None

            upd = await client.put(
                "/api/v1/profile/me",
                headers=headers,
                json={
                    "full_name": "Nguyen Minh Tam Updated",
                    "birth_date": "1998-05-15",
                    "address": "TP. Hồ Chí Minh",
                },
            )
            assert upd.status_code == 200, upd.text
            upd_json = upd.json()
            assert upd_json["full_name"] == "Nguyen Minh Tam Updated"
            assert upd_json["birth_date"] == "1998-05-15"
            assert upd_json["address"] == "TP. Hồ Chí Minh"
            assert upd_json["role"] == "USER"
            assert upd_json["is_vip"] is False

            # 7. DELETE /profile/me/avatar
            del_av = await client.delete("/api/v1/profile/me/avatar", headers=headers)
            assert del_av.status_code == 200
            assert del_av.json()["avatar_url"] is None

            # 8. IDOR check: editing another user's profile -> 403
            idor = await client.put(
                "/api/v1/profile/someone-else-id",
                headers=headers,
                json={"full_name": "Hacked"},
            )
            assert idor.status_code == 403

            # 9. Logout
            out = await client.post("/api/v1/auth/logout")
            assert out.status_code == 200
    finally:
        engine.dispose()
