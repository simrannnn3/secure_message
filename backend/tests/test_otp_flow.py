import pytest
from httpx import AsyncClient
from app.redis_client import redis_service


@pytest.mark.asyncio
async def test_full_otp_generation_resend_and_verification_flow(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # 1. Alice sends an OTP-protected message to Bob
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Confidential OTP Payload",
            "content": "SuperSecretPassword123!",
            "require_verification": True,
            "max_views": 5,
        },
    )
    assert send_resp.status_code == 201
    msg_id = send_resp.json()["id"]

    # 2. Bob views message before OTP -> content is None, is_verified is False
    view_unverified = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_unverified.status_code == 200
    assert view_unverified.json()["content"] is None
    assert view_unverified.json()["is_verified"] is False
    assert view_unverified.json()["require_verification"] is True

    # 3. Bob requests OTP
    req1 = await client.post(
        f"/api/v1/messages/{msg_id}/request-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert req1.status_code == 200
    otp1 = req1.json()["debug_otp"]
    assert otp1 is not None and len(otp1) == 6 and otp1.isdigit()

    # Verify Redis state
    stored_otp1 = await redis_service.get(f"otp:{msg_id}:bob@example.com")
    assert stored_otp1 == otp1

    # 4. Bob resends OTP -> old OTP replaced, new OTP generated
    req2 = await client.post(
        f"/api/v1/messages/{msg_id}/request-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert req2.status_code == 200
    otp2 = req2.json()["debug_otp"]
    assert otp2 is not None and len(otp2) == 6

    # Verify old OTP no longer valid if different
    if otp1 != otp2:
        fail_old = await client.post(
            f"/api/v1/messages/{msg_id}/verify-otp",
            headers={"Authorization": f"Bearer {bob_token}"},
            json={"otp": otp1},
        )
        assert fail_old.status_code == 400
        assert "attempt(s) remaining" in fail_old.json()["message"]

    # 5. Bob enters incorrect OTP
    fail_wrong = await client.post(
        f"/api/v1/messages/{msg_id}/verify-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
        json={"otp": "999999" if otp2 != "999999" else "888888"},
    )
    assert fail_wrong.status_code == 400
    assert "attempt(s) remaining" in fail_wrong.json()["message"]

    # 6. Bob enters correct OTP2
    verify_resp = await client.post(
        f"/api/v1/messages/{msg_id}/verify-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
        json={"otp": otp2},
    )
    assert verify_resp.status_code == 200
    assert "Verification successful" in verify_resp.json()["message"]

    # 7. Bob now reads the decrypted message
    view_verified = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_verified.status_code == 200
    assert view_verified.json()["content"] == "SuperSecretPassword123!"
    assert view_verified.json()["is_verified"] is True


@pytest.mark.asyncio
async def test_otp_expiry_and_max_attempts(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # Alice sends an OTP-protected message to Bob
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Brute Force Protection",
            "content": "TopSecretData",
            "require_verification": True,
        },
    )
    msg_id = send_resp.json()["id"]

    # Bob requests OTP
    await client.post(
        f"/api/v1/messages/{msg_id}/request-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
    )

    # 5 failed attempts
    for i in range(5):
        resp = await client.post(
            f"/api/v1/messages/{msg_id}/verify-otp",
            headers={"Authorization": f"Bearer {bob_token}"},
            json={"otp": f"{i:06d}"},
        )
        assert resp.status_code == 400

    # 6th attempt -> blocked
    resp_blocked = await client.post(
        f"/api/v1/messages/{msg_id}/verify-otp",
        headers={"Authorization": f"Bearer {bob_token}"},
        json={"otp": "111111"},
    )
    assert resp_blocked.status_code == 400
    assert "Maximum verification attempts exceeded" in resp_blocked.json()["message"] or "expired" in resp_blocked.json()["message"]
