"""Verification Suite for Adaptive Wellness Plan (Section 9 Requirements).

Tests:
1. Mood/emotion changes do NOT alter DASS-21 diagnosis or clinical results.
2. Users can swap, skip, pause, or activate low-energy rest mode.
3. No history is lost after swaps/adjustments (immutable `wellness_plan_versions`).
4. Zero mutation before explicit confirmation (`pending` proposal leaves active plan unchanged;
   `keep_current` preserves active plan).
5. Strict account isolation (User B cannot resolve or read User A's adjustments/plans).
6. Safety Engine handles self-harm signals independently of Gemini and encourages specialist care.
7. Analytics consent gates mood trend in Weekly Review.
"""

from __future__ import annotations

import os
from pathlib import Path

import httpx
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.deps import get_db
from app.core.mongodb import MongoDBManager
from app.main import app
from app.models.pg.base import generate_uuid
from app.models.pg.schema import PGScreeningResult
from app.repositories.pg_store import PGDatabaseAdapter

BACKEND_DIR = Path(__file__).resolve().parents[1]
ALEMBIC_INI = BACKEND_DIR / "alembic.ini"


def _setup_test_env(db_url: str, monkeypatch: pytest.MonkeyPatch):
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    prev = os.environ.get("ALEMBIC_DATABASE_URL")
    os.environ["ALEMBIC_DATABASE_URL"] = db_url
    try:
        command.upgrade(cfg, "head")
    finally:
        if prev is None:
            os.environ.pop("ALEMBIC_DATABASE_URL", None)
        else:
            os.environ["ALEMBIC_DATABASE_URL"] = prev

    engine = create_engine(db_url, connect_args={"check_same_thread": False}, future=True)

    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _rec):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON;")
        cur.close()

    SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def _override_get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setattr(settings, "DATABASE_BACKEND", "postgresql")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")  # deterministic offline test
    monkeypatch.setattr(MongoDBManager, "client", None)
    monkeypatch.setattr(MongoDBManager, "is_connected", False)
    MongoDBManager.set_pg_adapter_override(PGDatabaseAdapter(SessionLocal))
    app.dependency_overrides[get_db] = _override_get_db
    return SessionLocal, engine


async def _register_and_login(client: httpx.AsyncClient, email: str, name: str):
    r = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPassword123!", "full_name": name},
    )
    assert r.status_code == 201, r.text
    uid = r.json()["id"]
    l = await client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPassword123!"})
    assert l.status_code == 200, l.text
    return uid, {"Authorization": f"Bearer {l.json()['access_token']}"}


@pytest.mark.asyncio
async def test_adaptive_wellness_plan_all_safety_and_versioning_rules(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "adaptive_wellness.db"
    SessionLocal, engine = _setup_test_env(f"sqlite:///{db_file}", monkeypatch)
    transport = httpx.ASGITransport(app=app)

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            uid_a, headers_a = await _register_and_login(client, "user.a@example.com", "User A")
            uid_b, headers_b = await _register_and_login(client, "user.b@example.com", "User B")

            # Seed an existing DASS-21 screening result for User A
            with SessionLocal() as db:
                dass_id = generate_uuid()
                db.add(
                    PGScreeningResult(
                        id=dass_id,
                        user_id=uid_a,
                        questionnaire_code="DASS-21",
                        score=16,
                        max_score=42,
                        severity_level="moderate",
                        severity_label_vi="Mức độ vừa",
                    )
                )
                db.commit()

            # 1. Baseline plan setup
            base_res = await client.post(
                "/api/v1/wellness/baseline",
                headers=headers_a,
                json={
                    "focus_areas": ["calm_mind", "sleep_rest"],
                    "daily_time_minutes": 15,
                    "preferred_pace": "gentle",
                    "personal_note": "Gần đây hơi khó ngủ.",
                },
            )
            assert base_res.status_code == 200, base_res.text
            initial_daily = base_res.json()["daily_plan"]
            initial_act_ids = [a["id"] for a in initial_daily["activities"]]
            assert len(initial_act_ids) >= 1

            # 2. Check-in with wants_adjustment=True -> creates PENDING proposal WITHOUT mutating active plan!
            ck = await client.post(
                "/api/v1/wellness/daily/checkin",
                headers=headers_a,
                json={
                    "mood_score": 2,
                    "mood_label": "Mệt mỏi",
                    "energy_level": 1,
                    "available_minutes": 5,
                    "note": "Hôm nay công việc hơi áp lực.",
                    "wants_adjustment": True,
                },
            )
            assert ck.status_code == 200, ck.text
            proposal = ck.json()["proposal"]
            assert proposal is not None
            assert proposal["status"] == "pending"

            # Verify active daily plan was NOT mutated before confirmation
            plan_before_confirm = await client.get("/api/v1/wellness/plan", headers=headers_a)
            assert [a["id"] for a in plan_before_confirm.json()["daily_plan"]["activities"]] == initial_act_ids

            # Verify DASS-21 screening record was NOT altered by mood check-in
            with SessionLocal() as db:
                dass_after = db.execute(select(PGScreeningResult).where(PGScreeningResult.id == dass_id)).scalar_one()
                assert dass_after.score == 16
                assert dass_after.severity_level == "moderate"

            # 3. Cross-account isolation: User B CANNOT resolve User A's adjustment!
            cross = await client.post(
                f"/api/v1/wellness/adjustments/{proposal['id']}/resolve",
                headers=headers_b,
                json={"action": "apply"},
            )
            assert cross.status_code == 404

            # User B's overview must not contain User A's pending adjustments
            b_plan = await client.get("/api/v1/wellness/plan", headers=headers_b)
            assert b_plan.status_code == 200
            assert all(p["id"] != proposal["id"] for p in b_plan.json()["pending_adjustments"])

            # 4. User A chooses keep_current -> active plan remains untouched
            keep = await client.post(
                f"/api/v1/wellness/adjustments/{proposal['id']}/resolve",
                headers=headers_a,
                json={"action": "keep_current"},
            )
            assert keep.status_code == 200
            assert keep.json()["adjustment"]["status"] == "kept_current"
            assert [a["id"] for a in keep.json()["overview"]["daily_plan"]["activities"]] == initial_act_ids

            # 5. User A swaps an activity -> activity changes AND version history preserves snapshot
            target_act = initial_act_ids[0]
            swap_res = await client.post(
                f"/api/v1/wellness/daily/activities/{target_act}/feedback",
                headers=headers_a,
                json={
                    "outcome": "swapped",
                    "fit_rating": "too_hard",
                    "swap_activity_id": "grounding_54321",
                },
            )
            assert swap_res.status_code == 200, swap_res.text
            assert swap_res.json()["swapped_to"]["id"] == "grounding_54321"

            versions_res = await client.get("/api/v1/wellness/versions", headers=headers_a)
            assert versions_res.status_code == 200
            versions = versions_res.json()["items"]
            assert len(versions) >= 3  # initial_baseline + baseline_update + activity_swapped
            assert any(v["change_source"] == "activity_swapped" for v in versions)

            # 6. Compassionate Low-Energy & Pause/Resume
            low_e = await client.post("/api/v1/wellness/daily/low-energy", headers=headers_a)
            assert low_e.status_code == 200
            assert low_e.json()["overview"]["daily_plan"]["status"] == "low_energy_rest"

            p_res = await client.post("/api/v1/wellness/pause", headers=headers_a)
            assert p_res.status_code == 200
            assert p_res.json()["status"] == "paused"

            r_res = await client.post("/api/v1/wellness/resume", headers=headers_a)
            assert r_res.status_code == 200
            assert r_res.json()["status"] == "active"

            # 7. Independent Safety Engine catches self-harm crisis without Gemini & pushes NO tasks
            crisis = await client.post(
                "/api/v1/wellness/daily/checkin",
                headers=headers_a,
                json={
                    "mood_score": 1,
                    "mood_label": "Rất tệ",
                    "energy_level": 1,
                    "available_minutes": 5,
                    "note": "Mình quá bế tắc và muốn tự tử.",
                    "wants_adjustment": True,
                },
            )
            assert crisis.status_code == 200, crisis.text
            assert crisis.json()["safety"]["is_crisis"] is True
            assert crisis.json()["safety"]["level"] == "crisis"
            assert crisis.json()["safety"]["emergency_contacts"] is not None
            assert crisis.json()["proposal"] is None

            # 8. Analytics consent gates mood_trend in Weekly Review
            await client.put("/api/v1/me/consents", headers=headers_a, json={"analytics": False})
            wk_no_consent = await client.get("/api/v1/wellness/reviews/weekly", headers=headers_a)
            assert wk_no_consent.status_code == 200
            assert wk_no_consent.json()["mood_trend_available"] is False
            assert wk_no_consent.json()["mood_trend"] is None

            await client.put("/api/v1/me/consents", headers=headers_a, json={"analytics": True})
            wk_with_consent = await client.get("/api/v1/wellness/reviews/weekly", headers=headers_a)
            assert wk_with_consent.status_code == 200
            assert wk_with_consent.json()["mood_trend_available"] is True

            # 9. Monthly Review shows DASS-21 history & allows proposing new plan (pending until confirmed)
            mo = await client.get("/api/v1/wellness/reviews/monthly", headers=headers_a)
            assert mo.status_code == 200
            assert len(mo.json()["dass_history"]) == 1

            mo_prop = await client.post(
                "/api/v1/wellness/reviews/monthly/propose",
                headers=headers_a,
                json={"focus_areas": ["emotional_clarity", "social_connection"]},
            )
            assert mo_prop.status_code == 200
            assert mo_prop.json()["status"] == "pending"
    finally:
        MongoDBManager.set_pg_adapter_override(None)
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
