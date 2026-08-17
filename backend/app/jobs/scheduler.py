import asyncio
import logging
from datetime import datetime, timezone
from sqlalchemy import select, update
from sqlalchemy.orm import selectinload

from app.database import AsyncSessionLocal
from app.models.message import Message, MessageStatus, ShareLink, MessageRecipient
from app.models.security import SecurityEventType, SecuritySeverity
from app.security.audit import log_security_event
from app.redis_client import redis_service

logger = logging.getLogger("jobs.scheduler")


def utcnow():
    return datetime.now(timezone.utc)


class BackgroundJobRunner:
    def __init__(self):
        self.is_running = False
        self.task: asyncio.Task | None = None

    async def start(self):
        self.is_running = True
        self.task = asyncio.create_task(self._run_loop())
        logger.info("Background job scheduler started (interval: 15 seconds).")

    async def stop(self):
        self.is_running = False
        if self.task:
            self.task.cancel()
            try:
                await self.task
            except asyncio.CancelledError:
                pass
        logger.info("Background job scheduler stopped.")

    async def _run_loop(self):
        while self.is_running:
            try:
                await self.process_expirations()
                await self.process_scheduled_messages()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in background job loop: {e}", exc_info=True)
            
            await asyncio.sleep(15.0)

    async def process_expirations(self):
        """Finds expired messages and transitions them."""
        now = utcnow()
        async with AsyncSessionLocal() as db:
            query = (
                select(Message)
                .where(
                    Message.expires_at != None,
                    Message.expires_at <= now,
                    Message.status.in_([
                        MessageStatus.SENT.value,
                        MessageStatus.DELIVERED.value,
                        MessageStatus.VIEWED.value,
                    ]),
                )
                .options(selectinload(Message.recipients))
            )
            res = await db.execute(query)
            expired_messages = res.scalars().all()

            if not expired_messages:
                return

            logger.info(f"Processing {len(expired_messages)} newly expired messages...")
            for msg in expired_messages:
                msg.status = MessageStatus.EXPIRED.value

                # Deactivate share links
                await db.execute(
                    update(ShareLink)
                    .where(ShareLink.message_id == msg.id)
                    .values(is_active=False)
                )

                # Log audit
                await log_security_event(
                    db=db,
                    event_type=SecurityEventType.MESSAGE_EXPIRED,
                    severity=SecuritySeverity.INFO,
                    user_id=msg.sender_id,
                    details={"message_id": msg.id},
                )

                # Notify sender
                if msg.sender_id:
                    await redis_service.publish_event(
                        f"user:{msg.sender_id}",
                        {
                            "type": "message:expired",
                            "payload": {"message_id": msg.id, "subject": msg.subject},
                        },
                    )
                # Notify recipients
                for r in msg.recipients:
                    if r.recipient_user_id:
                        await redis_service.publish_event(
                            f"user:{r.recipient_user_id}",
                            {
                                "type": "message:expired",
                                "payload": {"message_id": msg.id, "subject": msg.subject},
                            },
                        )

            await db.commit()

    async def process_scheduled_messages(self):
        """Finds scheduled messages whose delivery time has arrived."""
        now = utcnow()
        async with AsyncSessionLocal() as db:
            query = (
                select(Message)
                .where(
                    Message.status == MessageStatus.SCHEDULED.value,
                    Message.scheduled_for != None,
                    Message.scheduled_for <= now,
                )
                .options(
                    selectinload(Message.recipients),
                    selectinload(Message.sender),
                )
            )
            res = await db.execute(query)
            scheduled_messages = res.scalars().all()

            if not scheduled_messages:
                return

            logger.info(f"Delivering {len(scheduled_messages)} scheduled messages...")
            for msg in scheduled_messages:
                msg.status = MessageStatus.SENT.value

                # Log audit
                await log_security_event(
                    db=db,
                    event_type=SecurityEventType.MESSAGE_SENT,
                    severity=SecuritySeverity.INFO,
                    user_id=msg.sender_id,
                    details={"message_id": msg.id, "scheduled_delivery": True},
                )

                # Emit real-time notification to recipients
                for r in msg.recipients:
                    if r.recipient_user_id:
                        await redis_service.publish_event(
                            f"user:{r.recipient_user_id}",
                            {
                                "type": "message:new",
                                "payload": {
                                    "message_id": msg.id,
                                    "sender_username": msg.sender.username if msg.sender else "Anonymous",
                                    "sender_email": msg.sender.email if msg.sender else "Unknown",
                                    "subject": msg.subject,
                                    "sensitivity_level": msg.sensitivity_level,
                                    "require_verification": msg.require_verification,
                                    "created_at": msg.created_at.isoformat(),
                                },
                            },
                        )

            await db.commit()


scheduler = BackgroundJobRunner()
