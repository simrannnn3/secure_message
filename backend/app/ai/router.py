from fastapi import APIRouter, Depends, HTTPException, status
from app.schemas.ai import AIAnalysisRequest, AIAnalysisResponse
from app.auth.dependencies import get_current_user
from app.models.user import User
from app.ai.client import ai_client
from app.security.rate_limiter import rate_limit_ai_analyze

router = APIRouter(prefix="/ai", tags=["AI Sensitivity Detection"])


@router.post(
    "/analyze",
    response_model=AIAnalysisResponse,
    dependencies=[Depends(rate_limit_ai_analyze)],
    summary="Analyze message draft for sensitive information and get security recommendations",
)
async def analyze_message_draft(
    req: AIAnalysisRequest,
    current_user: User = Depends(get_current_user),
):
    if not req.content or not req.content.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Content cannot be empty for analysis",
        )
    return await ai_client.analyze_text(req.subject, req.content)
