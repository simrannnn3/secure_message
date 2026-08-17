from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict
from app.schemas.message import AttachmentResponse


class ShareLinkCreate(BaseModel):
    message_id: str
    password: Optional[str] = Field(default=None, min_length=4, max_length=64)
    max_views: Optional[int] = Field(default=1)  # Default 1 view for shared links
    expiration_minutes: Optional[int] = Field(default=1440)  # Default 24h
    require_verification: bool = Field(default=False)


class ShareLinkResponse(BaseModel):
    id: str
    message_id: str
    share_url: str
    token: str
    has_password: bool
    max_views: Optional[int]
    view_count: int
    expires_at: Optional[datetime]
    require_verification: bool
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ShareLinkAccessRequest(BaseModel):
    password: Optional[str] = None
    recipient_email: Optional[str] = None
    otp: Optional[str] = None


class SharedMessageDetailResponse(BaseModel):
    id: str
    subject: str
    content: Optional[str] = None  # Decrypted content if authorized
    sensitivity_level: str
    status: str
    max_views: Optional[int]
    view_count: int
    remaining_views: Optional[int] = None
    expires_at: Optional[datetime]
    requires_password: bool = False
    requires_otp: bool = False
    is_revoked: bool = False
    is_expired: bool = False
    attachments: List[AttachmentResponse] = Field(default_factory=list)
    created_at: datetime
