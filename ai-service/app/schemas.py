from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class SensitivityLevel(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class DetectedCategory(str, Enum):
    PASSWORD = "password"
    API_KEY = "api_key"
    AUTH_CREDENTIAL = "authentication_credential"
    FINANCIAL_INFO = "financial_information"
    PERSONAL_INFO = "personal_information"
    PHONE_NUMBER = "phone_number"
    EMAIL = "email"
    ADDRESS = "address"
    ID_NUMBER = "identification_number"
    CONFIDENTIAL_BUSINESS = "confidential_business_information"
    PRIVATE_KEY = "private_key"
    OTHER_SENSITIVE = "other_sensitive_information"


class SecurityRecommendation(BaseModel):
    view_once: bool = Field(default=False, description="Whether to enforce single view")
    max_views: Optional[int] = Field(default=None, description="Recommended max views (null for unlimited)")
    expiration_minutes: int = Field(default=10080, description="Recommended expiration in minutes")
    require_verification: bool = Field(default=False, description="Whether to require recipient OTP verification")
    preset_name: str = Field(default="Normal", description="Preset name: Normal, Private, or Highly Sensitive")


class CategoryDetail(BaseModel):
    category: DetectedCategory
    description: str
    match_count: int = 1
    sample_redacted: Optional[str] = None


class AnalysisRequest(BaseModel):
    subject: Optional[str] = Field(default="", description="Message subject")
    content: str = Field(..., min_length=1, description="Message text content to analyze")


class AnalysisResponse(BaseModel):
    level: SensitivityLevel
    confidence: float = Field(..., ge=0.0, le=1.0)
    categories: List[str] = Field(default_factory=list)
    category_details: List[CategoryDetail] = Field(default_factory=list)
    reason: str
    recommendation: SecurityRecommendation
    metadata: Dict[str, Any] = Field(default_factory=dict)
