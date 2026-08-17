import json
import logging
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple
from fastapi import HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, func, or_, and_
from sqlalchemy.orm import selectinload

from app.models.user import User
from app.models.message import (
    Message,
    MessageRecipient,
    MessageView,
    Attachment,
    ShareLink,
    MessageStatus,
    SensitivityLevel,
)
from app.models.security import SecurityEventType, SecuritySeverity
from app.models.ai import AIAnalysis
from app.schemas.message import (
    MessageCreate,
    MessageListItem,
    MessageDetailResponse,
    AttachmentResponse,
    MessageStatsResponse,
)
from app.auth.security import encrypt_message_content, decrypt_message_content, ensure_utc
from app.security.audit import log_security_event, get_client_ip, get_user_agent
from app.security.suspicious import suspicious_detector
from app.redis_client import redis_service

logger = logging.getLogger("messages.service")


def utcnow():
    return datetime.now(timezone.utc)


class MessageService:
    async def create_message(
        self,
        db: AsyncSession,
        sender: User,
        data: MessageCreate,
        request: Optional[Request] = None,
    ) -> Message:
        # Calculate expiration
        expires_at = data.expires_at
        if not expires_at and data.expiration_minutes:
            expires_at = utcnow() + timedelta(minutes=data.expiration_minutes)

        # Encrypt content with AES-GCM-256
        encrypted_payload = encrypt_message_content(data.content)

        # Determine initial status
        is_scheduled = data.scheduled_for and data.scheduled_for > utcnow()
        initial_status = MessageStatus.SCHEDULED.value if is_scheduled else MessageStatus.SENT.value

        message = Message(
            sender_id=sender.id,
            subject=data.subject.strip(),
            encrypted_content=encrypted_payload,
            sensitivity_level=data.sensitivity_level.upper(),
            status=initial_status,
            max_views=data.max_views,
            view_count=0,
            expires_at=expires_at,
            scheduled_for=data.scheduled_for,
            require_verification=data.require_verification,
            is_revoked=False,
        )
        db.add(message)
        await db.flush()

        # Handle recipients
        recipient_emails = list({e.strip().lower() for e in data.recipient_emails})
        recipient_users_res = await db.execute(
            select(User).where(User.email.in_(recipient_emails))
        )
        found_users = {u.email: u for u in recipient_users_res.scalars().all()}

        for email in recipient_emails:
            matched_user = found_users.get(email)
            recipient = MessageRecipient(
                message_id=message.id,
                recipient_user_id=matched_user.id if matched_user else None,
                recipient_email=email,
                is_read=False,
            )
            db.add(recipient)

        # Store AI Analysis metadata if provided
        if data.ai_detected_categories or data.ai_confidence or data.ai_applied_preset:
            analysis = AIAnalysis(
                message_id=message.id,
                user_id=sender.id,
                sensitivity_level=data.sensitivity_level.upper(),
                confidence=data.ai_confidence or 0.90,
                detected_categories_json=json.dumps(data.ai_detected_categories),
                recommendation_json=json.dumps(data.ai_recommendation) if data.ai_recommendation else None,
                applied_preset=data.ai_applied_preset,
                user_overrode=data.ai_user_overrode,
            )
            db.add(analysis)

        await db.commit()
        
        # Reload with relationships
        reload_query = (
            select(Message)
            .where(Message.id == message.id)
            .options(selectinload(Message.recipients), selectinload(Message.attachments))
        )
        message = (await db.execute(reload_query)).scalar_one()

        # Log security audit
        await log_security_event(
            db=db,
            event_type=SecurityEventType.MESSAGE_SENT,
            severity=SecuritySeverity.INFO,
            user_id=sender.id,
            request=request,
            details={
                "message_id": message.id,
                "sensitivity": message.sensitivity_level,
                "recipients_count": len(recipient_emails),
                "max_views": message.max_views,
                "expires_at": message.expires_at.isoformat() if message.expires_at else None,
                "is_scheduled": is_scheduled,
            },
        )

        # Emit Real-time WebSocket notifications to online recipients (if sent immediately)
        if not is_scheduled:
            for email, matched_user in found_users.items():
                if matched_user:
                    await redis_service.publish_event(
                        f"user:{matched_user.id}",
                        {
                            "type": "message:new",
                            "payload": {
                                "message_id": message.id,
                                "sender_username": sender.username,
                                "sender_email": sender.email,
                                "subject": message.subject,
                                "sensitivity_level": message.sensitivity_level,
                                "require_verification": message.require_verification,
                                "created_at": message.created_at.isoformat(),
                            },
                        },
                    )

        return message

    async def get_inbox(
        self,
        db: AsyncSession,
        user: User,
        search: Optional[str] = None,
        unread_only: bool = False,
        sensitivity: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[MessageListItem]:
        query = (
            select(Message, MessageRecipient, User)
            .join(MessageRecipient, MessageRecipient.message_id == Message.id)
            .outerjoin(User, User.id == Message.sender_id)
            .where(
                or_(
                    MessageRecipient.recipient_user_id == user.id,
                    MessageRecipient.recipient_email == user.email,
                ),
                Message.status != MessageStatus.SCHEDULED.value,
            )
            .options(selectinload(Message.recipients), selectinload(Message.attachments))
            .order_by(Message.created_at.desc())
        )

        if unread_only:
            query = query.where(MessageRecipient.is_read == False)
        if sensitivity:
            query = query.where(Message.sensitivity_level == sensitivity.upper())
        if search:
            s_term = f"%{search.strip().lower()}%"
            query = query.where(
                or_(
                    Message.subject.ilike(s_term),
                    User.username.ilike(s_term),
                    User.email.ilike(s_term),
                )
            )

        query = query.offset(offset).limit(limit)
        results = (await db.execute(query)).all()

        items: List[MessageListItem] = []
        for msg, recip, sender_user in results:
            # Check if expired in real-time
            exp = ensure_utc(msg.expires_at)
            is_expired = exp and exp <= utcnow()
            current_status = MessageStatus.EXPIRED.value if is_expired else msg.status
            if msg.is_revoked:
                current_status = MessageStatus.REVOKED.value

            items.append(
                MessageListItem(
                    id=msg.id,
                    sender_id=msg.sender_id,
                    sender_email=sender_user.email if sender_user else "Unknown Sender",
                    sender_username=sender_user.username if sender_user else "Anonymous",
                    recipient_emails=[r.recipient_email for r in msg.recipients],
                    subject=msg.subject,
                    sensitivity_level=msg.sensitivity_level,
                    status=current_status,
                    max_views=msg.max_views,
                    view_count=msg.view_count,
                    require_verification=msg.require_verification,
                    is_revoked=msg.is_revoked,
                    expires_at=msg.expires_at,
                    scheduled_for=msg.scheduled_for,
                    attachment_count=len(msg.attachments),
                    created_at=msg.created_at,
                )
            )
        return items

    async def get_sent(
        self,
        db: AsyncSession,
        user: User,
        search: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> List[MessageListItem]:
        query = (
            select(Message)
            .where(Message.sender_id == user.id)
            .options(selectinload(Message.recipients), selectinload(Message.attachments))
            .order_by(Message.created_at.desc())
        )

        if search:
            s_term = f"%{search.strip().lower()}%"
            query = query.where(Message.subject.ilike(s_term))

        query = query.offset(offset).limit(limit)
        results = (await db.execute(query)).scalars().all()

        items: List[MessageListItem] = []
        for msg in results:
            exp = ensure_utc(msg.expires_at)
            is_expired = exp and exp <= utcnow()
            current_status = MessageStatus.EXPIRED.value if is_expired else msg.status
            if msg.is_revoked:
                current_status = MessageStatus.REVOKED.value

            items.append(
                MessageListItem(
                    id=msg.id,
                    sender_id=user.id,
                    sender_email=user.email,
                    sender_username=user.username,
                    recipient_emails=[r.recipient_email for r in msg.recipients],
                    subject=msg.subject,
                    sensitivity_level=msg.sensitivity_level,
                    status=current_status,
                    max_views=msg.max_views,
                    view_count=msg.view_count,
                    require_verification=msg.require_verification,
                    is_revoked=msg.is_revoked,
                    expires_at=msg.expires_at,
                    scheduled_for=msg.scheduled_for,
                    attachment_count=len(msg.attachments),
                    created_at=msg.created_at,
                )
            )
        return items

    async def view_message(
        self,
        db: AsyncSession,
        message_id: str,
        current_user: User,
        request: Optional[Request] = None,
    ) -> MessageDetailResponse:
        """
        Server-side enforcement of view limits with atomic row locking (preventing race conditions).
        """
        # Fetch message with recipients and attachments
        query = (
            select(Message)
            .where(Message.id == message_id)
            .options(
                selectinload(Message.recipients),
                selectinload(Message.attachments),
                selectinload(Message.sender),
            )
        )
        # Apply row-level lock if supported by backend (e.g. Postgres)
        if "postgresql" in str(db.bind.url):
            query = query.with_for_update()

        result = await db.execute(query)
        message = result.scalar_one_or_none()

        if not message:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Message not found",
            )

        # Check authorization (Must be sender or one of recipients)
        is_sender = (message.sender_id == current_user.id)
        recipient_entry = next(
            (r for r in message.recipients if r.recipient_user_id == current_user.id or r.recipient_email == current_user.email),
            None,
        )

        if not is_sender and not recipient_entry:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to view this message",
            )

        # Sender viewing their own message does not increment view count and can inspect status
        if is_sender:
            try:
                decrypted = decrypt_message_content(message.encrypted_content)
            except Exception:
                decrypted = "[Decryption Failed]"

            remaining = None
            if message.max_views is not None:
                remaining = max(0, message.max_views - message.view_count)

            return MessageDetailResponse(
                id=message.id,
                sender_id=message.sender_id,
                sender_email=message.sender.email if message.sender else "Unknown",
                sender_username=message.sender.username if message.sender else "Unknown",
                recipient_emails=[r.recipient_email for r in message.recipients],
                subject=message.subject,
                content=decrypted,
                sensitivity_level=message.sensitivity_level,
                status=message.status,
                max_views=message.max_views,
                view_count=message.view_count,
                remaining_views=remaining,
                require_verification=message.require_verification,
                is_verified=True,
                is_revoked=message.is_revoked,
                revoked_at=message.revoked_at,
                expires_at=message.expires_at,
                scheduled_for=message.scheduled_for,
                attachments=[AttachmentResponse.model_validate(a) for a in message.attachments],
                created_at=message.created_at,
                is_sender=True,
            )

        # RECIPIENT ACCESS CHECKS:
        # 1. Check Revocation
        if message.is_revoked:
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="This message has been revoked by the sender.",
            )

        # 2. Check Expiration
        msg_exp = ensure_utc(message.expires_at)
        if msg_exp and msg_exp <= utcnow():
            if message.status != MessageStatus.EXPIRED.value:
                message.status = MessageStatus.EXPIRED.value
                await db.commit()
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="This message has expired and is no longer available.",
            )

        # 3. Check OTP Recipient Verification
        if message.require_verification:
            is_verified = await redis_service.is_ticket_verified(message.id, current_user.email)
            if not is_verified:
                # Return metadata only with is_verified=False (UI will prompt for OTP)
                return MessageDetailResponse(
                    id=message.id,
                    sender_id=message.sender_id,
                    sender_email=message.sender.email if message.sender else "Unknown",
                    sender_username=message.sender.username if message.sender else "Unknown",
                    recipient_emails=[r.recipient_email for r in message.recipients],
                    subject=message.subject,
                    content=None,  # Do not decrypt content until verified!
                    sensitivity_level=message.sensitivity_level,
                    status=message.status,
                    max_views=message.max_views,
                    view_count=message.view_count,
                    remaining_views=message.max_views - message.view_count if message.max_views else None,
                    require_verification=True,
                    is_verified=False,
                    is_revoked=message.is_revoked,
                    revoked_at=message.revoked_at,
                    expires_at=message.expires_at,
                    scheduled_for=message.scheduled_for,
                    attachments=[],
                    created_at=message.created_at,
                    is_sender=False,
                )

        # 4. Atomic compare-and-swap view count increment to prevent race conditions
        if message.max_views is not None:
            cas_stmt = (
                update(Message)
                .where(
                    Message.id == message.id,
                    Message.is_revoked == False,
                    Message.view_count < message.max_views,
                )
                .values(view_count=Message.view_count + 1)
            )
            cas_res = await db.execute(cas_stmt)
            if cas_res.rowcount == 0:
                # Another concurrent request already consumed the last view!
                raise HTTPException(
                    status_code=status.HTTP_410_GONE,
                    detail="This message has reached its maximum view limit and is no longer available.",
                )
        else:
            await db.execute(
                update(Message)
                .where(Message.id == message.id)
                .values(view_count=Message.view_count + 1)
            )

        recipient_entry.is_read = True
        recipient_entry.read_at = utcnow()

        # Record View log
        ip = get_client_ip(request)
        ua = get_user_agent(request)
        view_record = MessageView(
            message_id=message.id,
            viewer_user_id=current_user.id,
            ip_address=ip,
            user_agent=ua,
            viewed_at=utcnow(),
        )
        db.add(view_record)
        await db.commit()

        # Reload updated message to get exact committed state
        reload_query = (
            select(Message)
            .where(Message.id == message.id)
            .options(
                selectinload(Message.recipients),
                selectinload(Message.attachments),
                selectinload(Message.sender),
            )
        )
        message = (await db.execute(reload_query)).scalar_one()

        # Check if this view exhausts max_views
        if message.max_views is not None and message.view_count >= message.max_views:
            message.status = MessageStatus.DESTROYED.value
            await db.commit()
        elif message.status == MessageStatus.SENT.value:
            message.status = MessageStatus.VIEWED.value
            await db.commit()

        # Decrypt message content
        decrypted_content = decrypt_message_content(message.encrypted_content)

        # Log security audit
        await log_security_event(
            db=db,
            event_type=SecurityEventType.MESSAGE_VIEWED,
            severity=SecuritySeverity.INFO,
            user_id=current_user.id,
            request=request,
            details={
                "message_id": message.id,
                "view_count": message.view_count,
                "max_views": message.max_views,
                "is_destroyed": message.status == MessageStatus.DESTROYED.value,
            },
        )

        # Emit WebSocket event to sender in real-time
        if message.sender_id:
            await redis_service.publish_event(
                f"user:{message.sender_id}",
                {
                    "type": "message:viewed",
                    "payload": {
                        "message_id": message.id,
                        "viewer_email": current_user.email,
                        "view_count": message.view_count,
                        "max_views": message.max_views,
                        "status": message.status,
                        "viewed_at": utcnow().isoformat(),
                    },
                },
            )

        remaining = None
        if message.max_views is not None:
            remaining = max(0, message.max_views - message.view_count)

        return MessageDetailResponse(
            id=message.id,
            sender_id=message.sender_id,
            sender_email=message.sender.email if message.sender else "Unknown",
            sender_username=message.sender.username if message.sender else "Unknown",
            recipient_emails=[r.recipient_email for r in message.recipients],
            subject=message.subject,
            content=decrypted_content,
            sensitivity_level=message.sensitivity_level,
            status=message.status,
            max_views=message.max_views,
            view_count=message.view_count,
            remaining_views=remaining,
            require_verification=message.require_verification,
            is_verified=True,
            is_revoked=message.is_revoked,
            revoked_at=message.revoked_at,
            expires_at=message.expires_at,
            scheduled_for=message.scheduled_for,
            attachments=[AttachmentResponse.model_validate(a) for a in message.attachments],
            created_at=message.created_at,
            is_sender=False,
        )

    async def revoke_message(
        self,
        db: AsyncSession,
        message_id: str,
        sender: User,
        request: Optional[Request] = None,
    ) -> Message:
        query = (
            select(Message)
            .where(Message.id == message_id)
            .options(selectinload(Message.recipients))
        )
        res = await db.execute(query)
        message = res.scalar_one_or_none()

        if not message:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Message not found",
            )

        if message.sender_id != sender.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You cannot revoke a message you did not send",
            )

        if message.is_revoked:
            return message

        message.is_revoked = True
        message.revoked_at = utcnow()
        message.status = MessageStatus.REVOKED.value

        # Deactivate any active share links
        await db.execute(
            update(ShareLink)
            .where(ShareLink.message_id == message.id)
            .values(is_active=False)
        )
        await db.commit()

        # Reload with recipients
        reload_query = (
            select(Message)
            .where(Message.id == message.id)
            .options(selectinload(Message.recipients))
        )
        message = (await db.execute(reload_query)).scalar_one()

        # Log security audit
        await log_security_event(
            db=db,
            event_type=SecurityEventType.MESSAGE_REVOKED,
            severity=SecuritySeverity.MEDIUM,
            user_id=sender.id,
            request=request,
            details={"message_id": message.id},
        )

        # Notify recipients via WebSocket
        for r in message.recipients:
            if r.recipient_user_id:
                await redis_service.publish_event(
                    f"user:{r.recipient_user_id}",
                    {
                        "type": "message:revoked",
                        "payload": {
                            "message_id": message.id,
                            "revoked_at": message.revoked_at.isoformat(),
                        },
                    },
                )

        return message

    async def get_stats(self, db: AsyncSession, user: User) -> MessageStatsResponse:
        now = utcnow()
        expiring_threshold = now + timedelta(hours=2)

        # Total Inbox
        inbox_count = await db.scalar(
            select(func.count(MessageRecipient.id)).where(
                or_(
                    MessageRecipient.recipient_user_id == user.id,
                    MessageRecipient.recipient_email == user.email,
                )
            )
        ) or 0

        # Unread Inbox
        unread_count = await db.scalar(
            select(func.count(MessageRecipient.id)).where(
                or_(
                    MessageRecipient.recipient_user_id == user.id,
                    MessageRecipient.recipient_email == user.email,
                ),
                MessageRecipient.is_read == False,
            )
        ) or 0

        # Sent
        sent_count = await db.scalar(
            select(func.count(Message.id)).where(Message.sender_id == user.id)
        ) or 0

        # Revoked
        revoked_count = await db.scalar(
            select(func.count(Message.id)).where(
                Message.sender_id == user.id, Message.is_revoked == True
            )
        ) or 0

        # Expiring Soon (received & not read/destroyed, expiring within 2 hours)
        expiring_soon = await db.scalar(
            select(func.count(Message.id))
            .join(MessageRecipient, MessageRecipient.message_id == Message.id)
            .where(
                or_(
                    MessageRecipient.recipient_user_id == user.id,
                    MessageRecipient.recipient_email == user.email,
                ),
                Message.expires_at != None,
                Message.expires_at > now,
                Message.expires_at <= expiring_threshold,
                Message.status.in_([MessageStatus.SENT.value, MessageStatus.DELIVERED.value]),
            )
        ) or 0

        # Security Alerts (events with severity HIGH/CRITICAL)
        security_alerts = await db.scalar(
            select(func.count())
            .select_from(AIAnalysis)
            .where(
                AIAnalysis.user_id == user.id,
                AIAnalysis.sensitivity_level.in_(["HIGH", "CRITICAL"]),
            )
        ) or 0

        return MessageStatsResponse(
            total_inbox=inbox_count,
            unread_inbox=unread_count,
            total_sent=sent_count,
            expiring_soon=expiring_soon,
            revoked_count=revoked_count,
            security_alerts=security_alerts,
        )


message_service = MessageService()
