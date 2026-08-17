import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_user_registration_and_login(client: AsyncClient):
    # 1. Register User
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "charlie@example.com",
            "username": "charlie",
            "password": "Password123!Safe",
            "full_name": "Charlie Chaplin",
        },
    )
    assert reg_resp.status_code == 201
    user_data = reg_resp.json()
    assert user_data["email"] == "charlie@example.com"
    assert user_data["username"] == "charlie"

    # 2. Login with valid credentials
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={
            "username_or_email": "charlie",
            "password": "Password123!Safe",
        },
    )
    assert login_resp.status_code == 200
    token_data = login_resp.json()
    assert "access_token" in token_data
    assert "refresh_token" in token_data
    access_token = token_data["access_token"]

    # 3. Access Protected /me endpoint
    me_resp = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "charlie@example.com"


@pytest.mark.asyncio
async def test_login_invalid_password(client: AsyncClient, alice_user):
    resp = await client.post(
        "/api/v1/auth/login",
        json={
            "username_or_email": "alice@example.com",
            "password": "WrongPassword123!",
        },
    )
    assert resp.status_code == 401
    assert "Invalid username or password" in resp.json()["message"]


@pytest.mark.asyncio
async def test_token_refresh(client: AsyncClient, alice_user):
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={
            "username_or_email": "alice@example.com",
            "password": "AliceSecurePassword123!",
        },
    )
    refresh_token = login_resp.json()["refresh_token"]

    # Refresh
    refresh_resp = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert refresh_resp.status_code == 200
    new_tokens = refresh_resp.json()
    assert "access_token" in new_tokens
    assert "refresh_token" in new_tokens


@pytest.mark.asyncio
async def test_logout_and_session_revocation(client: AsyncClient, alice_user):
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={
            "username_or_email": "alice@example.com",
            "password": "AliceSecurePassword123!",
        },
    )
    access_token = login_resp.json()["access_token"]

    # Logout
    logout_resp = await client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert logout_resp.status_code == 200

    # Verify access token is now rejected
    me_resp = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert me_resp.status_code == 401
