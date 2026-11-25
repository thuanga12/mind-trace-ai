"""
Controlled LIVE Gemini API integration test.
Skipped during normal pytest runs to avoid unnecessary API cost/quota usage.
Run explicitly with:
    $env:RUN_LIVE_GEMINI_TEST="1"; .\.venv\Scripts\python.exe -m pytest tests/test_gemini_live.py -v
"""

import os
import uuid
import pytest
from httpx import ASGITransport, AsyncClient
from app.core.config import settings
from app.core.mongodb import MongoDBManager
from app.main import app
from app.services.ai_service import AIService


@pytest.mark.asyncio
async def test_live_gemini_multiturn_and_http_200():
    if os.environ.get("RUN_LIVE_GEMINI_TEST") != "1":
        pytest.skip("Set RUN_LIVE_GEMINI_TEST=1 to execute live Gemini API verification.")
    if not settings.GEMINI_API_KEY:
        pytest.skip("GEMINI_API_KEY is not configured in backend/.env.")

    await MongoDBManager.connect()
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            # Register & login a temporary test user on mind_trace_ai_test
            test_email = f"live_gemini_{uuid.uuid4().hex[:8]}@test.com"
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": test_email,
                    "password": "Password123!",
                    "full_name": "Live Gemini Tester",
                },
            )
            assert reg.status_code in (200, 201), reg.text
            login = await client.post(
                "/api/v1/auth/login",
                json={"email": test_email, "password": "Password123!"},
            )
            assert login.status_code == 200, login.text
            token = login.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            # Turn 1: POST /api/v1/ai/chat -> HTTP 200 with real Vietnamese Gemini reply
            r1 = await client.post(
                "/api/v1/ai/chat",
                json={
                    "message": "Chào bạn, hôm nay mình tên Minh và mình hơi mệt vì học thi.",
                    "save_history": True,
                },
                headers=headers,
            )
            assert r1.status_code == 200, r1.text
            d1 = r1.json()
            assert d1["is_crisis_signal"] is False
            assert d1["saved"] is True
            assert d1["conversation_id"]
            assert d1["model"] == AIService.get_active_gemini_model()
            assert len(d1["reply"]) > 15
            conv_id = d1["conversation_id"]

            # Turn 2: Multi-turn context on same conversation_id -> HTTP 200 and remembers "Minh"
            r2 = await client.post(
                "/api/v1/ai/chat",
                json={
                    "message": "Bạn còn nhớ tên mình vừa nói là gì không?",
                    "conversation_id": conv_id,
                    "save_history": True,
                },
                headers=headers,
            )
            assert r2.status_code == 200, r2.text
            d2 = r2.json()
            assert d2["conversation_id"] == conv_id
            assert "minh" in d2["reply"].lower(), f"Expected 'Minh' in reply, got: {d2['reply']}"

            # Verify saved history & new conversation
            convs = await client.get("/api/v1/ai/conversations", headers=headers)
            assert convs.status_code == 200
            assert any(c["id"] == conv_id and c["message_count"] == 4 for c in convs.json())

            msgs = await client.get(f"/api/v1/ai/conversations/{conv_id}/messages", headers=headers)
            assert msgs.status_code == 200
            assert len(msgs.json()) == 4

            # New conversation (conversation_id=None) -> creates a distinct conversation
            r3 = await client.post(
                "/api/v1/ai/chat",
                json={"message": "Chào buổi chiều, mình muốn bắt đầu cuộc trò chuyện mới.", "save_history": True},
                headers=headers,
            )
            assert r3.status_code == 200, r3.text
            assert r3.json()["conversation_id"] != conv_id
    finally:
        await MongoDBManager.close()
