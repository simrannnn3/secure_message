from typing import Optional, Dict, Any, List
from datetime import datetime
from pydantic import BaseModel, ConfigDict


class SecurityEventResponse(BaseModel):
    id: str
    user_id: Optional[str]
    event_type: str
    severity: str
    ip_address: Optional[str]
    user_agent: Optional[str]
    details: Optional[Dict[str, Any]] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SuspiciousActivityAlert(BaseModel):
    alert_type: str
    description: str
    severity: str
    ip_address: Optional[str]
    timestamp: datetime
