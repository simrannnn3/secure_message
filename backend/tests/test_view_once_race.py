import asyncio
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_view_once_server_side_enforcement(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # Alice sends a View-Once message (max_views = 1)
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Self-Destruct Secret",
            "content": "This text should only be visible ONCE.",
            "sensitivity_level": "CRITICAL",
            "max_views": 1,
        },
    )
    msg_id = send_resp.json()["id"]

    # 1. First View -> Succeeds
    view_1 = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_1.status_code == 200
    assert view_1.json()["content"] == "This text should only be visible ONCE."
    assert view_1.json()["view_count"] == 1

    # 2. Second View -> 410 Gone (Message destroyed/limit reached)
    view_2 = await client.get(
        f"/api/v1/messages/{msg_id}",
        headers={"Authorization": f"Bearer {bob_token}"},
    )
    assert view_2.status_code == 410
    assert "maximum view limit" in view_2.json()["message"]


@pytest.mark.asyncio
async def test_view_once_concurrency_race_condition(
    client: AsyncClient, alice_token: str, bob_token: str
):
    # Alice sends a View-Once message
    send_resp = await client.post(
        "/api/v1/messages",
        headers={"Authorization": f"Bearer {alice_token}"},
        json={
            "recipient_emails": ["bob@example.com"],
            "subject": "Race Condition Test",
            "content": "Atomic lock prevents multiple concurrent readers from seeing this.",
            "sensitivity_level": "CRITICAL",
            "max_views": 1,
        },
    )
    msg_id = send_resp.json()["id"]

    # Launch 5 concurrent requests simultaneously to view the message
    async def attempt_view():
        return await client.get(
            f"/api/v1/messages/{msg_id}",
            headers={"Authorization": f"Bearer {bob_token}"},
        )

    responses = await asyncio.gather(*[attempt_view() for _ in range(5)])

    success_count = sum(1 for r in responses if r.status_code == 200)
    gone_count = sum(1 for r in responses if r.status_code == 410)

    # Exactly 1 request should succeed in viewing, and the rest should receive 410 Gone
    assert success_count == 1
    assert gone_count == 4
