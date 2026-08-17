import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_otp_attempt_limits(client: AsyncClient, alice_token: str, bob_token: str):
    # Alice creates OTP required message
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Brute Force Test",
            "content": "Secret information",
            "require_verification": True,
        },
    )
    msg_id = send_resp.json()["id"]

    # Bob requests OTP
    await client.post(
        f"/api/v1/messages/{msg_id}/request-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
    )

    # Bob sends 6 incorrect OTP attempts
    for _ in range(6):
        resp = await client.post(
            f"/api/v1/messages/{msg_id}/verify-otp",
            headers={"Authorization": f"Bearer {bob_token}"},
            json={"otp": "000000"},
        )
        assert resp.status_code == 400


@pytest.mark.asyncio
async def test_invalid_share_link_access(client: AsyncClient):
    resp = await client.post(
        "/api/v1/share/non_existent_token_12345/access",
        json={},
    )
    assert resp.status_code == 404
    assert "invalid" in resp.json()["message"]


@pytest.mark.asyncio
async def test_security_activity_logging(client: AsyncClient, alice_token: str):
    # Retrieve security timeline
    resp = await client.get(
        "/api/v1/security/activity",
        headers={"Authorization": f"Bearer {alice_token}"},
    )
    assert resp.status_code == 200
    events = resp.json()
    assert isinstance(events, list)
    assert len(events) > 0
