import json
import logging
import re
from typing import List, Optional, Tuple
import httpx

from app.config import settings
from app.schemas import (
    AnalysisRequest,
    AnalysisResponse,
    SensitivityLevel,
    DetectedCategory,
    CategoryDetail,
    SecurityRecommendation,
)
from app.patterns import scan_patterns, calculate_entropy, redact_sample
from app.prompts import SYSTEM_ANALYZER_PROMPT

logger = logging.getLogger("ai_service.analyzer")


class SensitivityAnalyzer:
    def __init__(self):
        self.settings = settings

    def _determine_level_and_recommendation(
        self, category_details: List[CategoryDetail], full_text: str
    ) -> Tuple[SensitivityLevel, float, str, SecurityRecommendation]:
        if not category_details:
            # Check for general high entropy strings (potential unformatted secrets)
            words = full_text.split()
            high_entropy_words = [w for w in words if len(w) >= 20 and calculate_entropy(w) > 3.8]
            if high_entropy_words:
                reason = "Potential high-entropy secret token or cryptographic material detected."
                rec = SecurityRecommendation(
                    view_once=True,
                    max_views=1,
                    expiration_minutes=60,
                    require_verification=True,
                    preset_name="Highly Sensitive",
                )
                return SensitivityLevel.HIGH, 0.82, reason, rec

            # Safe / Low Sensitivity
            reason = "No sensitive credentials, financial data, or confidential information detected."
            rec = SecurityRecommendation(
                view_once=False,
                max_views=None,
                expiration_minutes=10080,  # 7 days
                require_verification=False,
                preset_name="Normal",
            )
            return SensitivityLevel.LOW, 0.95, reason, rec

        # Evaluate severities from matches
        categories = {d.category for d in category_details}
        critical_categories = {
            DetectedCategory.PRIVATE_KEY,
            DetectedCategory.PASSWORD,
        }
        high_categories = {
            DetectedCategory.API_KEY,
            DetectedCategory.AUTH_CREDENTIAL,
            DetectedCategory.FINANCIAL_INFO,
            DetectedCategory.ID_NUMBER,
        }
        medium_categories = {
            DetectedCategory.CONFIDENTIAL_BUSINESS,
            DetectedCategory.PHONE_NUMBER,
        }

        # Check if financial includes full credit card or CVV
        has_credit_card = any(
            "Credit Card" in d.description or "CVV" in d.description
            for d in category_details
        )

        # Check if classified, top secret, or agency secret
        has_classified = any(
            "Classified" in d.description or "Top Secret" in d.description or "Agency" in d.description
            for d in category_details
        ) or bool(re.search(r"\b(top secret|classified|agency secret)\b", full_text, re.IGNORECASE))
        
        # Decide Level
        if categories.intersection(critical_categories) or has_credit_card:
            level = SensitivityLevel.CRITICAL
            confidence = 0.96
            matched_descs = ", ".join(d.description for d in category_details[:3])
            reason = f"Critical sensitive information detected ({matched_descs}). Highly recommended to restrict views and require verification."
            rec = SecurityRecommendation(
                view_once=True,
                max_views=1,
                expiration_minutes=60,  # 1 hour
                require_verification=True,
                preset_name="Highly Sensitive",
            )
        elif categories.intersection(high_categories) or has_classified:
            level = SensitivityLevel.HIGH
            confidence = 0.90
            matched_descs = ", ".join(d.description for d in category_details[:3])
            reason = f"High-risk sensitive content detected ({matched_descs}). View-once or short expiration is recommended."
            rec = SecurityRecommendation(
                view_once=True,
                max_views=1,
                expiration_minutes=60,  # 1 hour
                require_verification=True,
                preset_name="Highly Sensitive",
            )
        elif categories.intersection(medium_categories):
            level = SensitivityLevel.MEDIUM
            confidence = 0.85
            matched_descs = ", ".join(d.description for d in category_details[:3])
            reason = f"Moderate sensitivity information detected ({matched_descs}). Consider setting a view limit or 24-hour expiration."
            rec = SecurityRecommendation(
                view_once=False,
                max_views=5,
                expiration_minutes=1440,  # 24 hours
                require_verification=False,
                preset_name="Private",
            )
        else:
            # Low category e.g., standard email address
            level = SensitivityLevel.LOW
            confidence = 0.80
            reason = "Standard communication detected with low sensitivity indicators."
            rec = SecurityRecommendation(
                view_once=False,
                max_views=None,
                expiration_minutes=10080,
                require_verification=False,
                preset_name="Normal",
            )

        return level, confidence, reason, rec

    async def _analyze_with_llm(self, text: str) -> Optional[AnalysisResponse]:
        if not self.settings.AI_API_KEY or self.settings.AI_PROVIDER == "local":
            return None

        try:
            if self.settings.AI_PROVIDER == "openai":
                async with httpx.AsyncClient(timeout=4.0) as client:
                    response = await client.post(
                        "https://api.openai.com/v1/chat/completions",
                        headers={
                            "Authorization": f"Bearer {self.settings.AI_API_KEY}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": self.settings.AI_MODEL,
                            "messages": [
                                {"role": "system", "content": SYSTEM_ANALYZER_PROMPT},
                                {"role": "user", "content": text},
                            ],
                            "response_format": {"type": "json_object"},
                            "temperature": 0.1,
                        },
                    )
                    if response.status_code == 200:
                        data = response.json()
                        content = data["choices"][0]["message"]["content"]
                        parsed = json.loads(content)
                        return AnalysisResponse(**parsed)
        except Exception as e:
            logger.warning(f"LLM analysis failed, falling back to heuristic engine: {e}")
        return None

    async def analyze(self, request: AnalysisRequest) -> AnalysisResponse:
        full_text = f"{request.subject or ''}\n{request.content}".strip()
        
        # 1. Run high-accuracy heuristic scanner
        details = scan_patterns(full_text)
        level, confidence, reason, rec = self._determine_level_and_recommendation(
            details, full_text
        )

        categories_list = list({d.category.value for d in details})

        # 2. Try LLM if configured
        llm_response = await self._analyze_with_llm(full_text)
        if llm_response:
            # Blend LLM response: if LLM found higher risk, prioritize safety
            level_rank = {
                SensitivityLevel.LOW: 0,
                SensitivityLevel.MEDIUM: 1,
                SensitivityLevel.HIGH: 2,
                SensitivityLevel.CRITICAL: 3,
            }
            if level_rank.get(llm_response.level, 0) > level_rank.get(level, 0):
                level = llm_response.level
                confidence = max(confidence, llm_response.confidence)
                reason = llm_response.reason
                rec = llm_response.recommendation
                categories_list = list(set(categories_list + llm_response.categories))

        return AnalysisResponse(
            level=level,
            confidence=round(confidence, 2),
            categories=categories_list,
            category_details=details,
            reason=reason,
            recommendation=rec,
            metadata={
                "char_count": len(full_text),
                "analyzer": "hybrid" if llm_response else "heuristic",
            },
        )


analyzer = SensitivityAnalyzer()
