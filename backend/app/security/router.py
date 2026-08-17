import json
from typing import List, Optional
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from app.database import get_db
from app.models.user import User
from app.models.security import SecurityEvent, SecuritySeverity
from app.schemas.security import SecurityEventResponse, SuspiciousActivityAlert
from app.auth.dependencies import get_current_user

router = APIRouter(prefix="/security", tags=["Security"])


@router.get(
    "/activity",
    response_model=List[SecurityEventResponse],
    summary="Get user security events and audit activity timeline",
)
async def get_security_activity(
    event_type: Optional[str] = None,
    severity: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(SecurityEvent)
        .where(
            or_(
                SecurityEvent.user_id == current_user.id,
                # Include system-level alerts relevant to user
            )
        )
        .order_by(SecurityEvent.created_at.desc())
    )

    if event_type:
        query = query.where(SecurityEvent.event_type == event_type.upper())
    if severity:
        query = query.where(SecurityEvent.severity == severity.upper())

    query = query.offset(offset).limit(limit)
    results = (await db.execute(query)).scalars().all()

    events: List[SecurityEventResponse] = []
    for ev in results:
        parsed_details = None
        if ev.details_json:
            try:
                parsed_details = json.loads(ev.details_json)
            except Exception:
                parsed_details = {"raw": ev.details_json}

        events.append(
            SecurityEventResponse(
                id=ev.id,
                user_id=ev.user_id,
                event_type=ev.event_type,
                severity=ev.severity,
                ip_address=ev.ip_address,
                user_agent=ev.user_agent,
                details=parsed_details,
                created_at=ev.created_at,
            )
        )

    return events


@router.get(
    "/alerts",
    response_model=List[SuspiciousActivityAlert],
    summary="Get active security alerts for the current user",
)
async def get_security_alerts(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    cutoff = datetime.now(timezone.utc) - timedelta(days=7)
    query = (
        select(SecurityEvent)
        .where(
            SecurityEvent.user_id == current_user.id,
            SecurityEvent.severity.in_([SecuritySeverity.HIGH.value, SecuritySeverity.CRITICAL.value]),
            SecurityEvent.created_at >= cutoff,
        )
        .order_by(SecurityEvent.created_at.desc())
        .limit(10)
    )
    results = (await db.execute(query)).scalars().all()

    alerts: List[SuspiciousActivityAlert] = []
    for ev in results:
        details = {}
        if ev.details_json:
            try:
                details = json.loads(ev.details_json)
            except Exception:
                pass
        desc = details.get("reason") or f"Security alert of type {ev.event_type}"
        alerts.append(
            SuspiciousActivityAlert(
                alert_type=ev.event_type,
                description=desc,
                severity=ev.severity,
                ip_address=ev.ip_address,
                timestamp=ev.created_at,
            )
        )
    return alerts
