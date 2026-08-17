import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.user import User
from app.models.message import Message, ShareLink, MessageView, MessageStatus
from app.models.security import SecurityEventType, SecuritySeverity
from app.schemas.share import (
    ShareLinkCreate,
    ShareLinkResponse,
    ShareLinkAccessRequest,
    SharedMessageDetailResponse,
)
from app.schemas.message import AttachmentResponse, OTPRequestResponse
from app.auth.dependencies import get_current_user
from app.auth.security import (
    hash_password,
    verify_password,
    decrypt_message_content,
    ensure_utc,
)
from app.security.audit import log_security_event, get_client_ip, get_user_agent
from app.security.suspicious import suspicious_detector
from app.security.rate_limiter import rate_limit_share_access
from app.redis_client import redis_service

router = APIRouter(prefix="/share", tags=["Sharing"])


def utcnow():
    return datetime.now(timezone.utc)


@router.post(
    "",
    response_model=ShareLinkResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a secure temporary share link for a message",
)
async def create_share_link(
    data: ShareLinkCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify message ownership
    res = await db.execute(select(Message).where(Message.id == data.message_id))
    message = res.scalar_one_or_none()
    if not message:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Message not found"
        )
    if message.sender_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot generate a share link for a message you do not own",
        )

    # Generate secure random token
    token = secrets.token_urlsafe(32)

    expires_at = None
    if data.expiration_minutes:
        expires_at = utcnow() + timedelta(minutes=data.expiration_minutes)

    pwd_hash = hash_password(data.password) if data.password else None

    share_link = ShareLink(
        message_id=message.id,
        token=token,
        password_hash=pwd_hash,
        max_views=data.max_views,
        view_count=0,
        expires_at=expires_at,
        require_verification=data.require_verification,
        is_active=True,
    )
    db.add(share_link)
    await db.commit()
    await db.refresh(share_link)

    await log_security_event(
        db=db,
        event_type=SecurityEventType.SHARE_LINK_CREATED,
        severity=SecuritySeverity.INFO,
        user_id=current_user.id,
        request=request,
        details={
            "message_id": message.id,
            "max_views": data.max_views,
            "has_password": bool(data.password),
        },
    )

    base_url = str(request.base_url).rstrip("/")
    share_url = f"{base_url}/shared/{token}"

    return ShareLinkResponse(
        id=share_link.id,
        message_id=share_link.message_id,
        share_url=share_url,
        token=share_link.token,
        has_password=bool(share_link.password_hash),
        max_views=share_link.max_views,
        view_count=share_link.view_count,
        expires_at=share_link.expires_at,
        require_verification=share_link.require_verification,
        is_active=share_link.is_active,
        created_at=share_link.created_at,
    )


@router.post(
    "/{token}/access",
    response_model=SharedMessageDetailResponse,
    dependencies=[Depends(rate_limit_share_access)],
    summary="Access and decrypt a shared message via token",
)
async def access_shared_message(
    token: str,
    req: ShareLinkAccessRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(ShareLink)
        .where(ShareLink.token == token)
        .options(
            selectinload(ShareLink.message).selectinload(Message.attachments),
        )
    )
    if "postgresql" in str(db.bind.url):
        query = query.with_for_update()

    res = await db.execute(query)
    share_link = res.scalar_one_or_none()

    if not share_link or not share_link.is_active:
        await suspicious_detector.record_invalid_share_probe(db=db, token=token, request=request)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shared link is invalid or no longer exists.",
        )

    message = share_link.message
    if not message:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")

    # Check Revocation
    if message.is_revoked:
        share_link.is_active = False
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This message has been revoked by the sender.",
        )

    # Check Expiration (of link or underlying message)
    link_exp = ensure_utc(share_link.expires_at)
    msg_exp = ensure_utc(message.expires_at)
    if (link_exp and link_exp <= utcnow()) or (msg_exp and msg_exp <= utcnow()):
        share_link.is_active = False
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This shared message has expired.",
        )

    # Check View Limit
    if share_link.max_views is not None and share_link.view_count >= share_link.max_views:
        share_link.is_active = False
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This shared link has reached its maximum view limit.",
        )

    # Check Password Protection
    if share_link.password_hash:
        if not req.password or not verify_password(req.password, share_link.password_hash):
            return SharedMessageDetailResponse(
                id=message.id,
                subject=message.subject,
                content=None,
                sensitivity_level=message.sensitivity_level,
                status=message.status,
                max_views=share_link.max_views,
                view_count=share_link.view_count,
                remaining_views=share_link.max_views - share_link.view_count if share_link.max_views else None,
                expires_at=share_link.expires_at,
                requires_password=True,
                requires_otp=share_link.require_verification,
                created_at=share_link.created_at,
            )

    # Check OTP verification if required
    if share_link.require_verification:
        identifier = req.recipient_email or "anonymous_share"
        is_verified = await redis_service.is_ticket_verified(share_link.token, identifier)
        if not is_verified:
            return SharedMessageDetailResponse(
                id=message.id,
                subject=message.subject,
                content=None,
                sensitivity_level=message.sensitivity_level,
                status=message.status,
                max_views=share_link.max_views,
                view_count=share_link.view_count,
                remaining_views=share_link.max_views - share_link.view_count if share_link.max_views else None,
                expires_at=share_link.expires_at,
                requires_password=bool(share_link.password_hash),
                requires_otp=True,
                created_at=share_link.created_at,
            )

    # Increment view count atomically
    share_link.view_count += 1
    if share_link.max_views is not None and share_link.view_count >= share_link.max_views:
        share_link.is_active = False

    # Also log MessageView
    ip = get_client_ip(request)
    ua = get_user_agent(request)
    view_record = MessageView(
        message_id=message.id,
        viewer_user_id=None,
        ip_address=ip,
        user_agent=ua,
        viewed_at=utcnow(),
    )
    db.add(view_record)
    await db.commit()

    # Decrypt content
    decrypted_content = decrypt_message_content(message.encrypted_content)

    await log_security_event(
        db=db,
        event_type=SecurityEventType.SHARE_LINK_ACCESSED,
        severity=SecuritySeverity.INFO,
        user_id=message.sender_id,
        request=request,
        details={"message_id": message.id, "share_token": token[:8] + "..."},
    )

    remaining = None
    if share_link.max_views is not None:
        remaining = max(0, share_link.max_views - share_link.view_count)

    return SharedMessageDetailResponse(
        id=message.id,
        subject=message.subject,
        content=decrypted_content,
        sensitivity_level=message.sensitivity_level,
        status=message.status,
        max_views=share_link.max_views,
        view_count=share_link.view_count,
        remaining_views=remaining,
        expires_at=share_link.expires_at,
        requires_password=False,
        requires_otp=False,
        attachments=[AttachmentResponse.model_validate(a) for a in message.attachments],
        created_at=share_link.created_at,
    )
