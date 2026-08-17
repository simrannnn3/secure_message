import uuid
from datetime import datetime, timezone
from enum import Enum
from sqlalchemy import Column, String, DateTime, ForeignKey, Index, Text
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class SecurityEventType(str, Enum):
    LOGIN_SUCCESS = "LOGIN_SUCCESS"
    LOGIN_FAILED = "LOGIN_FAILED"
    LOGOUT = "LOGOUT"
    PASSWORD_CHANGE = "PASSWORD_CHANGE"
    SESSION_CREATED = "SESSION_CREATED"
    SESSION_REVOKED = "SESSION_REVOKED"
    MESSAGE_SENT = "MESSAGE_SENT"
    MESSAGE_VIEWED = "MESSAGE_VIEWED"
    MESSAGE_EXPIRED = "MESSAGE_EXPIRED"
    MESSAGE_REVOKED = "MESSAGE_REVOKED"
    SHARE_LINK_CREATED = "SHARE_LINK_CREATED"
    SHARE_LINK_ACCESSED = "SHARE_LINK_ACCESSED"
    OTP_REQUESTED = "OTP_REQUESTED"
    OTP_VERIFICATION_SUCCESS = "OTP_VERIFICATION_SUCCESS"
    OTP_VERIFICATION_FAILED = "OTP_VERIFICATION_FAILED"
    RATE_LIMIT_EXCEEDED = "RATE_LIMIT_EXCEEDED"
    SUSPICIOUS_ACCESS = "SUSPICIOUS_ACCESS"


class SecuritySeverity(str, Enum):
    INFO = "INFO"
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class SecurityEvent(Base):
    __tablename__ = "security_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    event_type = Column(String(50), nullable=False, index=True)
    severity = Column(String(20), default=SecuritySeverity.INFO.value, nullable=False, index=True)
    ip_address = Column(String(100), nullable=True)
    user_agent = Column(String(500), nullable=True)
    details_json = Column(Text, nullable=True)  # Structured JSON context
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    # Relationships
    user = relationship("User", back_populates="security_events")

    __table_args__ = (
        Index("idx_security_user_event", "user_id", "event_type", "created_at"),
    )
