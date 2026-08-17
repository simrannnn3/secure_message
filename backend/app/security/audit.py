import json
import logging
from typing import Optional, Dict, Any
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.security import SecurityEvent, SecurityEventType, SecuritySeverity
from app.redis_client import redis_service

logger = logging.getLogger("security.audit")


def get_client_ip(request: Optional[Request]) -> Optional[str]:
    if not request:
        return None
    # Check X-Forwarded-For first
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def get_user_agent(request: Optional[Request]) -> Optional[str]:
    if not request:
        return None
    return request.headers.get("user-agent", "")[:500]


async def log_security_event(
    db: AsyncSession,
    event_type: SecurityEventType,
    severity: SecuritySeverity = SecuritySeverity.INFO,
    user_id: Optional[str] = None,
    request: Optional[Request] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None,
) -> SecurityEvent:
    ip = ip_address or get_client_ip(request)
    ua = user_agent or get_user_agent(request)
    
    details_str = json.dumps(details) if details else None

    event = SecurityEvent(
        user_id=user_id,
        event_type=event_type.value,
        severity=severity.value,
        ip_address=ip,
        user_agent=ua,
        details_json=details_str,
    )
    db.add(event)
    try:
        await db.commit()
        await db.refresh(event)
    except Exception as e:
        logger.error(f"Failed to persist security event to DB: {e}")
        await db.rollback()

    # If critical/high or suspicious, notify user via WebSocket PubSub
    if user_id and severity in [SecuritySeverity.HIGH, SecuritySeverity.CRITICAL]:
        await redis_service.publish_event(
            f"user:{user_id}",
            {
                "type": "security:alert",
                "payload": {
                    "event_type": event_type.value,
                    "severity": severity.value,
                    "details": details or {},
                    "created_at": event.created_at.isoformat(),
                },
            },
        )

    return event
