from datetime import datetime, timedelta, timezone
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_normal_message_lifecycle(client: AsyncClient, alice_token: str, bob_token: str):
    # Alice sends a message to Bob
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Project Specs",
            "content": "Here is the confidential architecture document content.",
            "sensitivity_level": "LOW",
            "max_views": None,
            "expiration_minutes": 60,
            "require_verification": False,
        },
    )
    assert send_resp.status_code == 201
    msg_data = send_resp.json()
    msg_id = msg_data["id"]

    # Bob checks inbox
    inbox_resp = await client.get(
        "/api/v1/messages/inbox",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert inbox_resp.status_code == 200
    inbox = inbox_resp.json()
    assert any(m["id"] == msg_id for m in inbox)

    # Bob views and decrypts message
    view_resp = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_resp.status_code == 200
    detail = view_resp.json()
    assert detail["content"] == "Here is the confidential architecture document content."
    assert detail["view_count"] == 1


@pytest.mark.asyncio
async def test_message_revocation(client: AsyncClient, alice_token: str, bob_token: str):
    # Alice sends a message
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Revoke Test",
            "content": "This will be revoked before Bob reads it.",
            "sensitivity_level": "MEDIUM",
        },
    )
    msg_id = send_resp.json()["id"]

    # Alice revokes it
    revoke_resp = await client.post(
        f"/api/v1/messages/{msg_id}/revoke",
        headers={"Authorization": f"Bearer {alice_token}"},
    )
    assert revoke_resp.status_code == 200
    assert revoke_resp.json()["is_revoked"] is True

    # Bob tries to view it -> 410 Gone
    view_resp = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_resp.status_code == 410
    assert "revoked" in view_resp.json()["message"]


@pytest.mark.asyncio
async def test_unauthorized_user_cannot_view_or_revoke(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # Alice sends message to Charlie (not Bob)
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["charlie@example.com"],
            "subject": "Private for Charlie",
            "content": "Secret content",
        },
    )
    msg_id = send_resp.json()["id"]

    # Bob tries to view it -> 403 Forbidden
    view_resp = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_resp.status_code == 403

    # Bob tries to revoke Alice's message -> 403 Forbidden
    revoke_resp = await client.post(
        f"/api/v1/messages/{msg_id}/revoke",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert revoke_resp.status_code == 403


@pytest.mark.asyncio
async def test_recipient_otp_verification_flow(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # Alice sends a message requiring OTP verification
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "High Security Payload",
            "content": "Super sensitive decrypted content!",
            "sensitivity_level": "HIGH",
            "require_verification": True,
        },
    )
    msg_id = send_resp.json()["id"]

    # Bob tries to view without verification -> content is None, is_verified is False
    view_unverified = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_unverified.status_code == 200
    assert view_unverified.json()["content"] is None
    assert view_unverified.json()["is_verified"] is False

    # Bob requests OTP
    otp_req = await client.post(
        f"/api/v1/messages/{msg_id}/request-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert otp_req.status_code == 200
    debug_otp = otp_req.json()["debug_otp"]
    assert debug_otp is not None and len(debug_otp) == 6

    # Bob verifies OTP
    verify_resp = await client.post(
        f"/api/v1/messages/{msg_id}/verify-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
        json={"otp": debug_otp},
    )
    assert verify_resp.status_code == 200

    # Bob can now view and decrypt the message
    view_verified = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_verified.status_code == 200
    assert view_verified.json()["content"] == "Super sensitive decrypted content!"
    assert view_verified.json()["is_verified"] is True
