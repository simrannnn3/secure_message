from datetime import datetime, timezone
from typing import Optional
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models.user import User, Session
from app.auth.security import decode_jwt_token, ensure_utc

bearer_scheme = HTTPBearer(auto_error=False)


async def get_token_from_request(
    request: Request,
    auth: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[str]:
    if auth and auth.credentials:
        return auth.credentials
    # Fallback check for cookie or query param (e.g. for WS or media)
    cookie_token = request.cookies.get("access_token")
    if cookie_token:
        return cookie_token
    query_token = request.query_params.get("token")
    if query_token:
        return query_token
    return None


async def get_current_user_and_session(
    token: Optional[str] = Depends(get_token_from_request),
    db: AsyncSession = Depends(get_db),
) -> tuple[User, Session]:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_jwt_token(token)
    if not payload or payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")
    session_id = payload.get("sid")

    if not user_id or not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token payload",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Validate active user & non-revoked session
    query = (
        select(User, Session)
        .join(Session, Session.user_id == User.id)
        .where(
            User.id == user_id,
            User.is_active == True,
            Session.id == session_id,
            Session.is_revoked == False,
        )
    )
    result = await db.execute(query)
    row = result.first()

    if not row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked or user is inactive",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user, user_session = row
    
    # Check session expiration
    now = datetime.now(timezone.utc)
    sess_exp = ensure_utc(user_session.expires_at)
    if sess_exp and sess_exp < now:
        user_session.is_revoked = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired. Please log in again.",
        )

    # Touch last active time periodically (every minute)
    last_active = ensure_utc(user_session.last_active_at)
    if last_active and (now - last_active).total_seconds() > 60:
        user_session.last_active_at = now
        await db.commit()

    return user, user_session


async def get_current_user(
    user_and_session: tuple[User, Session] = Depends(get_current_user_and_session),
) -> User:
    return user_and_session[0]


async def get_current_session(
    user_and_session: tuple[User, Session] = Depends(get_current_user_and_session),
) -> Session:
    return user_and_session[1]


async def get_optional_user(
    token: Optional[str] = Depends(get_token_from_request),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    if not token:
        return None
    try:
        payload = decode_jwt_token(token)
        if not payload or payload.get("type") != "access":
            return None
        user_id = payload.get("sub")
        session_id = payload.get("sid")
        if not user_id or not session_id:
            return None
        
        query = (
            select(User)
            .join(Session, Session.user_id == User.id)
            .where(
                User.id == user_id,
                User.is_active == True,
                Session.id == session_id,
                Session.is_revoked == False,
            )
        )
        res = await db.execute(query)
        return res.scalar_one_or_none()
    except Exception:
        return None
