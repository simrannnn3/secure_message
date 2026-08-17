from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models.user import User
from app.models.message import Message, MessageRecipient
from app.auth.dependencies import get_current_user
from app.schemas.message import (
    MessageCreate,
    MessageListItem,
    MessageDetailResponse,
    RecipientVerifyRequest,
    OTPRequestResponse,
    MessageStatsResponse,
)
from app.messages.service import message_service
from app.redis_client import redis_service
from app.security.audit import log_security_event
from app.security.suspicious import suspicious_detector
from app.security.rate_limiter import rate_limit_otp_requests
from app.models.security import SecurityEventType, SecuritySeverity

router = APIRouter(prefix="/messages", tags=["Messages"])


@router.post(
    "",
    response_model=MessageListItem,
    status_code=status.HTTP_201_CREATED,
    summary="Compose and send a new secure message",
)
async def send_message(
    data: MessageCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    msg = await message_service.create_message(
        db=db, sender=current_user, data=data, request=request
    )
    return MessageListItem(
        id=msg.id,
        sender_id=current_user.id,
        sender_email=current_user.email,
        sender_username=current_user.username,
        recipient_emails=[r.recipient_email for r in msg.recipients],
        subject=msg.subject,
        sensitivity_level=msg.sensitivity_level,
        status=msg.status,
        max_views=msg.max_views,
        view_count=msg.view_count,
        require_verification=msg.require_verification,
        is_revoked=msg.is_revoked,
        expires_at=msg.expires_at,
        scheduled_for=msg.scheduled_for,
        attachment_count=len(msg.attachments) if msg.attachments else 0,
        created_at=msg.created_at,
    )


@router.get(
    "/inbox",
    response_model=List[MessageListItem],
    summary="List received secure messages for the authenticated user",
)
async def get_inbox(
    search: Optional[str] = None,
    unread_only: bool = False,
    sensitivity: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await message_service.get_inbox(
        db=db,
        user=current_user,
        search=search,
        unread_only=unread_only,
        sensitivity=sensitivity,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/sent",
    response_model=List[MessageListItem],
    summary="List sent secure messages dispatched by the authenticated user",
)
async def get_sent(
    search: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await message_service.get_sent(
        db=db, user=current_user, search=search, limit=limit, offset=offset
    )


@router.get(
    "/stats",
    response_model=MessageStatsResponse,
    summary="Get summary metrics for user's inbox and sent vault",
)
async def get_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await message_service.get_stats(db=db, user=current_user)


@router.get(
    "/{message_id}",
    response_model=MessageDetailResponse,
    summary="View and decrypt a secure message",
)
async def view_message(
    message_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await message_service.view_message(
        db=db, message_id=message_id, current_user=current_user, request=request
    )


@router.post(
    "/{message_id}/revoke",
    response_model=MessageListItem,
    summary="Revoke access to a previously sent secure message",
)
async def revoke_message(
    message_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    msg = await message_service.revoke_message(
        db=db, message_id=message_id, sender=current_user, request=request
    )
    return MessageListItem(
        id=msg.id,
        sender_id=current_user.id,
        sender_email=current_user.email,
        sender_username=current_user.username,
        recipient_emails=[r.recipient_email for r in msg.recipients],
        subject=msg.subject,
        sensitivity_level=msg.sensitivity_level,
        status=msg.status,
        max_views=msg.max_views,
        view_count=msg.view_count,
        require_verification=msg.require_verification,
        is_revoked=msg.is_revoked,
        expires_at=msg.expires_at,
        scheduled_for=msg.scheduled_for,
        attachment_count=0,
        created_at=msg.created_at,
    )


@router.post(
    "/{message_id}/request-otp",
    response_model=OTPRequestResponse,
    dependencies=[Depends(rate_limit_otp_requests)],
    summary="Request a one-time verification code to view a protected message",
)
async def request_otp(
    message_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Verify user is a recipient of this message
    res = await db.execute(
        select(MessageRecipient).where(
            MessageRecipient.message_id == message_id,
            (MessageRecipient.recipient_user_id == current_user.id)
            | (MessageRecipient.recipient_email == current_user.email),
        )
    )
    recipient = res.scalar_one_or_none()
    if not recipient:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a designated recipient of this message",
        )

    # Generate OTP in Redis
    otp = await redis_service.store_otp(message_id, current_user.email)

    await log_security_event(
        db=db,
        event_type=SecurityEventType.OTP_REQUESTED,
        severity=SecuritySeverity.INFO,
        user_id=current_user.id,
        request=request,
        details={"message_id": message_id, "recipient": current_user.email},
    )

    return OTPRequestResponse(
        message_id=message_id,
        identifier=current_user.email,
        expires_in_seconds=300,
        debug_otp=otp,  # included for easy dev/demo testing
        message=f"Verification passcode sent to {current_user.email}.",
    )


@router.post(
    "/{message_id}/verify-otp",
    status_code=status.HTTP_200_OK,
    summary="Verify OTP to unlock a sensitive message",
)
async def verify_otp(
    message_id: str,
    req: RecipientVerifyRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    success, reason, remaining = await redis_service.verify_otp_detailed(
        message_id, current_user.email, req.otp
    )

    if not success:
        await suspicious_detector.record_failed_otp(
            db=db,
            message_id=message_id,
            identifier=current_user.email,
            request=request,
            user_id=current_user.id,
        )
        if reason == "MAX_ATTEMPTS_EXCEEDED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Too many attempts. Maximum verification attempts exceeded. Please request a new passcode.",
            )
        elif reason == "EXPIRED_OR_NOT_FOUND":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Passcode has expired or was not requested. Please request a new passcode.",
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Incorrect passcode. {remaining} attempt(s) remaining.",
            )

    await log_security_event(
        db=db,
        event_type=SecurityEventType.OTP_VERIFICATION_SUCCESS,
        severity=SecuritySeverity.INFO,
        user_id=current_user.id,
        request=request,
        details={"message_id": message_id},
    )

    return {"message": "Verification successful. Message is unlocked for decryption."}
