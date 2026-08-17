from typing import List, Optional, Any, Dict
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class AttachmentResponse(BaseModel):
    id: str
    file_name: str
    file_size: int
    content_type: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MessageCreate(BaseModel):
    recipient_emails: List[EmailStr] = Field(..., min_length=1)
    subject: str = Field(..., min_length=1, max_length=255)
    content: str = Field(..., min_length=1)
    sensitivity_level: str = Field(default="LOW")
    max_views: Optional[int] = Field(default=None)  # None = unlimited, 1 = view once
    expiration_minutes: Optional[int] = Field(default=10080)  # default 7 days
    expires_at: Optional[datetime] = None
    scheduled_for: Optional[datetime] = None
    require_verification: bool = Field(default=False)
    
    # AI tracking metadata
    ai_applied_preset: Optional[str] = None
    ai_user_overrode: bool = False
    ai_detected_categories: List[str] = Field(default_factory=list)
    ai_confidence: Optional[float] = None
    ai_recommendation: Optional[Dict[str, Any]] = None


class MessageRecipientInfo(BaseModel):
    id: str
    recipient_email: str
    recipient_user_id: Optional[str]
    is_read: bool
    read_at: Optional[datetime]

    model_config = ConfigDict(from_attributes=True)


class MessageListItem(BaseModel):
    id: str
    sender_id: Optional[str]
    sender_email: Optional[str]
    sender_username: Optional[str]
    recipient_emails: List[str]
    subject: str
    sensitivity_level: str
    status: str
    max_views: Optional[int]
    view_count: int
    require_verification: bool
    is_revoked: bool
    expires_at: Optional[datetime]
    scheduled_for: Optional[datetime]
    attachment_count: int = 0
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MessageDetailResponse(BaseModel):
    id: str
    sender_id: Optional[str]
    sender_email: Optional[str]
    sender_username: Optional[str]
    recipient_emails: List[str]
    subject: str
    content: Optional[str] = None  # Decrypted plaintext (only if authorized & not expired/revoked/destroyed)
    sensitivity_level: str
    status: str
    max_views: Optional[int]
    view_count: int
    remaining_views: Optional[int] = None
    require_verification: bool
    is_verified: bool = False
    is_revoked: bool
    revoked_at: Optional[datetime]
    expires_at: Optional[datetime]
    scheduled_for: Optional[datetime]
    attachments: List[AttachmentResponse] = Field(default_factory=list)
    created_at: datetime
    is_sender: bool = False

    model_config = ConfigDict(from_attributes=True)


class RecipientVerifyRequest(BaseModel):
    otp: str = Field(..., min_length=6, max_length=6)


class OTPRequestResponse(BaseModel):
    message_id: str
    identifier: str
    expires_in_seconds: int
    debug_otp: Optional[str] = None  # Available in dev/demo for easy testing
    message: str = "Verification code has been dispatched."


class MessageStatsResponse(BaseModel):
    total_inbox: int
    unread_inbox: int
    total_sent: int
    expiring_soon: int
    revoked_count: int
    security_alerts: int
