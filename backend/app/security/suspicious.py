import logging
from typing import Optional
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.redis_client import redis_service
from app.models.security import SecurityEventType, SecuritySeverity
from app.security.audit import log_security_event, get_client_ip

logger = logging.getLogger("security.suspicious")


class SuspiciousActivityDetector:
    @staticmethod
    async def record_failed_login(
        db: AsyncSession, username_or_email: str, request: Request, user_id: Optional[str] = None
    ):
        ip = get_client_ip(request) or "unknown"
        key = f"suspicious:failed_login:{ip}"
        count = await redis_service.incr(key)
        if count == 1:
            await redis_service.expire(key, 300)  # 5 min window

        # If >= 3 failed attempts, trigger suspicious alert
        severity = SecuritySeverity.HIGH if count >= 3 else SecuritySeverity.LOW
        
        await log_security_event(
            db=db,
            event_type=SecurityEventType.LOGIN_FAILED,
            severity=severity,
            user_id=user_id,
            request=request,
            details={
                "attempted_identifier": username_or_email,
                "consecutive_failures": count,
                "flagged_suspicious": count >= 3,
            },
        )

        if count >= 5:
            # Also log a distinct suspicious access alarm
            await log_security_event(
                db=db,
                event_type=SecurityEventType.SUSPICIOUS_ACCESS,
                severity=SecuritySeverity.CRITICAL,
                user_id=user_id,
                request=request,
                details={
                    "reason": "Excessive failed login attempts detected",
                    "consecutive_failures": count,
                },
            )

    @staticmethod
    async def record_failed_otp(
        db: AsyncSession, message_id: str, identifier: str, request: Request, user_id: Optional[str] = None
    ):
        ip = get_client_ip(request) or "unknown"
        key = f"suspicious:failed_otp:{ip}"
        count = await redis_service.incr(key)
        if count == 1:
            await redis_service.expire(key, 300)

        severity = SecuritySeverity.HIGH if count >= 3 else SecuritySeverity.MEDIUM

        await log_security_event(
            db=db,
            event_type=SecurityEventType.OTP_VERIFICATION_FAILED,
            severity=severity,
            user_id=user_id,
            request=request,
            details={
                "message_id": message_id,
                "identifier": identifier,
                "failures_from_ip": count,
            },
        )

    @staticmethod
    async def record_invalid_share_probe(
        db: AsyncSession, token: str, request: Request
    ):
        ip = get_client_ip(request) or "unknown"
        key = f"suspicious:share_probe:{ip}"
        count = await redis_service.incr(key)
        if count == 1:
            await redis_service.expire(key, 60)

        if count >= 5:
            await log_security_event(
                db=db,
                event_type=SecurityEventType.SUSPICIOUS_ACCESS,
                severity=SecuritySeverity.HIGH,
                request=request,
                details={
                    "reason": "Repeated probe of invalid or expired share links",
                    "probes_count": count,
                    "sample_token": token[:8] + "...",
                },
            )


suspicious_detector = SuspiciousActivityDetector()
