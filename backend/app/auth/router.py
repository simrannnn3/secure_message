from datetime import datetime, timezone
import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from app.database import get_db
from app.models.user import User, Session
from app.models.security import SecurityEventType, SecuritySeverity
from app.schemas.auth import (
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    RefreshTokenRequest,
    ChangePasswordRequest,
    SessionResponse,
)
from app.schemas.user import UserResponse
from app.auth.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    hash_token,
    decode_jwt_token,
    ensure_utc,
)
from app.auth.dependencies import (
    get_current_user,
    get_current_session,
    get_current_user_and_session,
)
from app.security.audit import log_security_event, get_client_ip, get_user_agent
from app.security.suspicious import suspicious_detector
from app.security.rate_limiter import rate_limit_auth_login, rate_limit_auth_register

router = APIRouter(prefix="/auth", tags=["Authentication"])


def parse_device_info(user_agent: Optional[str]) -> str:
    if not user_agent:
        return "Unknown Device"
    ua = user_agent.lower()
    if "mobile" in ua or "android" in ua or "iphone" in ua:
        return "Mobile Device"
    if "macintosh" in ua or "mac os" in ua:
        return "Mac Desktop"
    if "windows" in ua:
        return "Windows PC"
    if "linux" in ua:
        return "Linux Device"
    return "Web Browser"


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth_register)],
    summary="Register a new user account",
)
async def register(
    req: RegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    # Check if email or username exists
    existing = await db.execute(
        select(User).where((User.email == req.email) | (User.username == req.username))
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username or email is already registered",
        )

    user = User(
        email=req.email.lower().strip(),
        username=req.username.strip(),
        hashed_password=hash_password(req.password),
        full_name=req.full_name,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    await log_security_event(
        db=db,
        event_type=SecurityEventType.SESSION_CREATED,
        severity=SecuritySeverity.INFO,
        user_id=user.id,
        request=request,
        details={"action": "user_registered", "email": user.email},
    )

    return user


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(rate_limit_auth_login)],
    summary="Authenticate user and obtain JWT session tokens",
)
async def login(
    req: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    identifier = req.username_or_email.strip().lower()
    
    result = await db.execute(
        select(User).where((User.email == identifier) | (User.username == identifier))
    )
    user = result.scalar_one_or_none()

    if not user or not verify_password(req.password, user.hashed_password):
        await suspicious_detector.record_failed_login(
            db=db,
            username_or_email=req.username_or_email,
            request=request,
            user_id=user.id if user else None,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account has been disabled",
        )

    # Create new session
    ip = get_client_ip(request)
    ua = get_user_agent(request)
    device = parse_device_info(ua)
    
    # We create the session row first to get session_id
    session = Session(
        user_id=user.id,
        refresh_token_hash="pending",
        user_agent=ua,
        ip_address=ip,
        device_info=device,
        expires_at=datetime.now(timezone.utc),  # will update after creating token
    )
    db.add(session)
    await db.flush()

    # Generate tokens
    access_token = create_access_token(user.id, user.email, session.id)
    raw_refresh_token, refresh_expires_at = create_refresh_token(user.id, session.id)

    session.refresh_token_hash = hash_token(raw_refresh_token)
    session.expires_at = refresh_expires_at
    await db.commit()

    # Set secure HttpOnly cookies for security
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        samesite="lax",
        secure=False,  # Can set to True in HTTPS production
        max_age=15 * 60,
    )
    response.set_cookie(
        key="refresh_token",
        value=raw_refresh_token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=7 * 24 * 3600,
    )

    await log_security_event(
        db=db,
        event_type=SecurityEventType.LOGIN_SUCCESS,
        severity=SecuritySeverity.INFO,
        user_id=user.id,
        request=request,
        details={"session_id": session.id, "device": device},
    )

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh_token,
        expires_in=15 * 60,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Rotate tokens using a valid refresh token",
)
async def refresh_token(
    req: RefreshTokenRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
):
    token = req.refresh_token or request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token is missing",
        )

    payload = decode_jwt_token(token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    user_id = payload.get("sub")
    session_id = payload.get("sid")
    token_hash = hash_token(token)

    query = (
        select(User, Session)
        .join(Session, Session.user_id == User.id)
        .where(
            User.id == user_id,
            Session.id == session_id,
            Session.refresh_token_hash == token_hash,
            Session.is_revoked == False,
        )
    )
    res = await db.execute(query)
    row = res.first()

    if not row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session is invalid or has been revoked",
        )

    user, user_session = row
    now = datetime.now(timezone.utc)
    sess_exp = ensure_utc(user_session.expires_at)
    if sess_exp and sess_exp < now:
        user_session.is_revoked = True
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired. Please log in again.",
        )

    # Issue new access token and rotate refresh token
    new_access_token = create_access_token(user.id, user.email, user_session.id)
    new_refresh_token, refresh_expires_at = create_refresh_token(user.id, user_session.id)

    user_session.refresh_token_hash = hash_token(new_refresh_token)
    user_session.expires_at = refresh_expires_at
    user_session.last_active_at = now
    await db.commit()

    response.set_cookie(
        key="access_token",
        value=new_access_token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=15 * 60,
    )
    response.set_cookie(
        key="refresh_token",
        value=new_refresh_token,
        httponly=True,
        samesite="lax",
        secure=False,
        max_age=7 * 24 * 3600,
    )

    return TokenResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        expires_in=15 * 60,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/logout",
    status_code=status.HTTP_200_OK,
    summary="Log out and revoke the current session",
)
async def logout(
    request: Request,
    response: Response,
    user_and_session: tuple[User, Session] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    user, user_session = user_and_session
    user_session.is_revoked = True
    await db.commit()

    response.delete_cookie("access_token")
    response.delete_cookie("refresh_token")

    await log_security_event(
        db=db,
        event_type=SecurityEventType.LOGOUT,
        severity=SecuritySeverity.INFO,
        user_id=user.id,
        request=request,
        details={"session_id": user_session.id},
    )

    return {"message": "Successfully logged out"}


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get currently authenticated user",
)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post(
    "/change-password",
    status_code=status.HTTP_200_OK,
    summary="Change user password and revoke other sessions",
)
async def change_password(
    req: ChangePasswordRequest,
    request: Request,
    user_and_session: tuple[User, Session] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    user, current_session = user_and_session

    if not verify_password(req.current_password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect current password",
        )

    user.hashed_password = hash_password(req.new_password)
    user.updated_at = datetime.now(timezone.utc)

    # Revoke all OTHER sessions for security
    await db.execute(
        update(Session)
        .where(Session.user_id == user.id, Session.id != current_session.id)
        .values(is_revoked=True)
    )
    await db.commit()

    await log_security_event(
        db=db,
        event_type=SecurityEventType.PASSWORD_CHANGE,
        severity=SecuritySeverity.HIGH,
        user_id=user.id,
        request=request,
        details={"revoked_other_sessions": True},
    )

    return {"message": "Password changed successfully. All other sessions have been revoked."}


@router.get(
    "/sessions",
    response_model=List[SessionResponse],
    summary="List active sessions for current user",
)
async def get_sessions(
    user_and_session: tuple[User, Session] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    user, current_session = user_and_session

    result = await db.execute(
        select(Session)
        .where(Session.user_id == user.id)
        .order_by(Session.last_active_at.desc())
    )
    sessions = result.scalars().all()

    response_items = []
    for s in sessions:
        item = SessionResponse(
            id=s.id,
            user_agent=s.user_agent,
            ip_address=s.ip_address,
            device_info=s.device_info,
            is_current=(s.id == current_session.id),
            is_revoked=s.is_revoked,
            created_at=s.created_at,
            last_active_at=s.last_active_at,
        )
        response_items.append(item)

    return response_items


@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_200_OK,
    summary="Revoke a specific active session",
)
async def revoke_session(
    session_id: str,
    request: Request,
    user_and_session: tuple[User, Session] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    user, current_session = user_and_session

    result = await db.execute(
        select(Session).where(Session.id == session_id, Session.user_id == user.id)
    )
    target_session = result.scalar_one_or_none()

    if not target_session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found",
        )

    target_session.is_revoked = True
    await db.commit()

    await log_security_event(
        db=db,
        event_type=SecurityEventType.SESSION_REVOKED,
        severity=SecuritySeverity.MEDIUM,
        user_id=user.id,
        request=request,
        details={"revoked_session_id": session_id},
    )

    return {"message": "Session revoked successfully"}
