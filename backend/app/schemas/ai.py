from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class AIAnalysisRequest(BaseModel):
    subject: Optional[str] = ""
    content: str = Field(..., min_length=1)


class SecurityRecommendation(BaseModel):
    view_once: bool = False
    max_views: Optional[int] = None
    expiration_minutes: int = 10080
    require_verification: bool = False
    preset_name: str = "Normal"


class CategoryDetail(BaseModel):
    category: str
    description: str
    match_count: int = 1
    sample_redacted: Optional[str] = None


class AIAnalysisResponse(BaseModel):
    level: str
    confidence: float
    categories: List[str] = Field(default_factory=list)
    category_details: List[CategoryDetail] = Field(default_factory=list)
    reason: str
    recommendation: SecurityRecommendation
    metadata: Dict[str, Any] = Field(default_factory=dict)
