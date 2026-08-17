import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_ai_analyze_endpoint_fallback(client: AsyncClient, alice_token: str):
    # Tests that /api/v1/ai/analyze returns structured recommendations even if AI service is mocked / fallback
    resp = await client.post(
        "/api/v1/ai/analyze",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "subject": "Confidential Specs",
            "content": "Here is the key: sk-live-1234567890abcdef1234567890",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["level"] in ["HIGH", "CRITICAL"]
    assert "recommendation" in data
    assert data["recommendation"]["view_once"] is True


@pytest.mark.asyncio
async def test_ai_analyze_passwords_and_bank_credentials(client: AsyncClient, alice_token: str):
    # Tests user scenario: "MY password is 345678"
    resp1 = await client.post(
        "/api/v1/ai/analyze",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "subject": "BANK",
            "content": "MY password is 345678",
        },
    )
    assert resp1.status_code == 200
    data1 = resp1.json()
    assert data1["level"] in ["HIGH", "CRITICAL"]
    assert "password" in data1["categories"]
    assert data1["recommendation"]["require_verification"] is True

    # Tests banking scenario: bank account and routing number
    resp2 = await client.post(
        "/api/v1/ai/analyze",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "subject": "Wiring details",
            "content": "bank account number is 9876543210 and routing number is 123456789",
        },
    )
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2["level"] in ["HIGH", "CRITICAL"]
    assert "financial_information" in data2["categories"]


@pytest.mark.asyncio
async def test_compose_with_ai_recommendation_override(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # Sender overrides AI recommendation (e.g. AI recommends view_once=True, but sender sends with max_views=5)
    resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Custom Override",
            "content": "Secret note",
            "sensitivity_level": "HIGH",
            "max_views": 5,
            "ai_applied_preset": "Custom",
            "ai_user_overrode": True,
            "ai_detected_categories": ["password"],
            "ai_confidence": 0.95,
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["max_views"] == 5
