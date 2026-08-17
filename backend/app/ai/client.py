import logging
import re
import math
import httpx
from typing import Optional, List, Dict, Any

from app.config import settings
from app.schemas.ai import AIAnalysisResponse, SecurityRecommendation, CategoryDetail

logger = logging.getLogger("ai.client")


def _luhn_checksum(card_number: str) -> bool:
    digits = [int(d) for d in re.sub(r"\D", "", card_number)]
    if len(digits) < 13 or len(digits) > 19:
        return False
    checksum = 0
    reverse_digits = digits[::-1]
    for i, digit in enumerate(reverse_digits):
        if i % 2 == 1:
            doubled = digit * 2
            checksum += doubled - 9 if doubled > 9 else doubled
        else:
            checksum += digit
    return checksum % 10 == 0


def _calculate_entropy(text: str) -> float:
    if not text:
        return 0.0
    entropy = 0.0
    length = len(text)
    freq: Dict[str, int] = {}
    for char in text:
        freq[char] = freq.get(char, 0) + 1
    for count in freq.values():
        p = count / length
        entropy -= p * math.log2(p)
    return entropy


def _redact_sample(sample: str) -> str:
    cleaned = sample.strip()
    if len(cleaned) <= 4:
        return "****"
    if len(cleaned) <= 8:
        return cleaned[:2] + "****" + cleaned[-1:]
    return cleaned[:3] + "..." + cleaned[-3:]


# Built-in high-accuracy pattern definitions
PATTERNS = [
    # 1. Cryptographic Private Keys & Certificates
    {
        "category": "private_key",
        "pattern": re.compile(r"-----BEGIN (?:RSA|DSA|EC|OPENSSH|PGP|ENCRYPTED|PRIVATE)?\s*KEY-----[\s\S]*?-----END (?:RSA|DSA|EC|OPENSSH|PGP|ENCRYPTED|PRIVATE)?\s*KEY-----", re.IGNORECASE),
        "description": "Cryptographic Private Key or Certificate",
        "level": "CRITICAL",
    },
    {
        "category": "private_key",
        "pattern": re.compile(r"(?:ssh-rsa|ssh-dss|ecdsa-sha2-nistp256|ssh-ed25519)\s+[A-Za-z0-9+/]+={0,2}", re.IGNORECASE),
        "description": "SSH Key Material",
        "level": "CRITICAL",
    },
    # 2. Passwords, PINs, Logins & Credentials (including 'password is ...', 'pin is ...', 'my password = ...')
    {
        "category": "password",
        "pattern": re.compile(r"\b(?:(?:my|the|admin|root|login|user|account|secret|master|db|database)?\s*(?:password|passwd|pwd|passcode|pass\s*code|pin|security\s*pin|atm\s*pin))\s*(?:is|are|:|:=|=|\s)\s*([^\s\r\n]{3,64})", re.IGNORECASE),
        "description": "Plaintext Password, PIN, or Passcode",
        "level": "HIGH",
    },
    {
        "category": "password",
        "pattern": re.compile(r"\b(?:db_password|database_password|mysql_pwd|postgres_password|redis_password|auth_pass)\s*(?:is|are|:|:=|=|\s)\s*([^\s\r\n]{3,64})", re.IGNORECASE),
        "description": "Database Connection Credential",
        "level": "CRITICAL",
    },
    # 3. AWS Credentials
    {
        "category": "api_key",
        "pattern": re.compile(r"\b(AKIA|ASIA|AROA|AIPA)[0-9A-Z]{16}\b"),
        "description": "AWS Access Key ID",
        "level": "CRITICAL",
    },
    {
        "category": "api_key",
        "pattern": re.compile(r"(?:aws_secret_access_key|aws_secret_key|secret_access_key)\s*(?:is|are|:|:=|=|\s)\s*([A-Za-z0-9/+=]{40})", re.IGNORECASE),
        "description": "AWS Secret Access Key",
        "level": "CRITICAL",
    },
    # 4. GitHub / GitLab / Stripe / Slack / OpenAI / Cloud Keys
    {
        "category": "api_key",
        "pattern": re.compile(r"\b(ghp_[A-Za-z0-9_]{36}|github_pat_[A-Za-z0-9_]{82}|gho_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_\-]{20,})\b"),
        "description": "GitHub/GitLab Personal Access Token",
        "level": "CRITICAL",
    },
    {
        "category": "api_key",
        "pattern": re.compile(r"\b(sk[-_][a-zA-Z0-9_\-]{16,64}|sk-proj-[a-zA-Z0-9_\-]{30,}|sk_live_[0-9a-zA-Z]{16,}|rk_live_[0-9a-zA-Z]{16,})\b"),
        "description": "OpenAI / Stripe Secret Key",
        "level": "CRITICAL",
    },
    {
        "category": "api_key",
        "pattern": re.compile(r"\b(xoxb-[0-9]{11,13}-[0-9]{11,13}-[a-zA-Z0-9]{24}|xoxp-[0-9]{11,13}-[0-9]{11,13}-[a-zA-Z0-9]{24})\b"),
        "description": "Slack API Token",
        "level": "HIGH",
    },
    # 5. JSON Web Tokens (JWT) & Auth Credentials
    {
        "category": "auth_credential",
        "pattern": re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b"),
        "description": "JSON Web Token (JWT)",
        "level": "HIGH",
    },
    # 6. Generic API Keys & Secrets ('api key is ...', 'secret key: ...')
    {
        "category": "api_key",
        "pattern": re.compile(r"\b(?:(?:my|the|prod|production|dev|test|app|client|master|encryption|signing)?\s*(?:api[_\-\s]?key|api[_\-\s]?secret|secret[_\-\s]?key|access[_\-\s]?token|auth[_\-\s]?token|bearer[_\-\s]?token|client[_\-\s]?secret|app[_\-\s]?secret|master[_\-\s]?key|private[_\-\s]?token))\s*(?:is|are|:|:=|=|\s)\s*([a-zA-Z0-9_\-\.\/+=]{8,128})", re.IGNORECASE),
        "description": "API Key or Secret identifier",
        "level": "HIGH",
    },
    # 7. Bank Accounts, Routing Numbers & Banking Credentials
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b(?:(?:bank\s*)?account\s*(?:number|num|#|no\.?)?|checking\s*account|savings\s*account|bank\s*acc)\s*(?:is|are|:|:=|=|\s)\s*([0-9\-]{6,24})\b", re.IGNORECASE),
        "description": "Bank Account Number",
        "level": "CRITICAL",
    },
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b(?:(?:aba\s*)?routing\s*(?:number|num|#|no\.?)?|transit\s*number|sort\s*code)\s*(?:is|are|:|:=|=|\s)\s*([0-9\-]{6,12})\b", re.IGNORECASE),
        "description": "Bank Routing / Sort Code",
        "level": "CRITICAL",
    },
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b(?:swift\s*(?:code|bic)?|bic\s*(?:code)?)\s*(?:is|are|:|:=|=|\s)\s*([A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b", re.IGNORECASE),
        "description": "Bank SWIFT / BIC Code",
        "level": "HIGH",
    },
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b[A-Z]{2}[0-9]{2}(?:[ ]?[0-9]{4}){4,7}(?:[ ]?[0-9]{1,4})?\b"),
        "description": "International Bank Account Number (IBAN)",
        "level": "CRITICAL",
    },
    # 8. Credit & Debit Cards + CVV/CVC Codes
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|6(?:011|5[0-9][0-9])[0-9]{12}|3[47][0-9]{13}|3(?:0[0-5]|[68][0-9])[0-9]{11})\b"),
        "description": "Credit Card Number (Visa, Mastercard, Amex, Discover)",
        "level": "CRITICAL",
        "validator": _luhn_checksum,
    },
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b(?:4[0-9]{3}[\s\-][0-9]{4}[\s\-][0-9]{4}[\s\-][0-9]{4}|5[1-5][0-9]{2}[\s\-][0-9]{4}[\s\-][0-9]{4}[\s\-][0-9]{4})\b"),
        "description": "Formatted Credit Card Number",
        "level": "CRITICAL",
        "validator": _luhn_checksum,
    },
    {
        "category": "financial_information",
        "pattern": re.compile(r"\b(?:cvv|cvc|cvv2|cvc2|card\s*security\s*code|security\s*code|card\s*verification)\s*(?:is|are|:|:=|=|\s)\s*([0-9]{3,4})\b", re.IGNORECASE),
        "description": "Credit Card CVV/CVC Code",
        "level": "CRITICAL",
    },
    # 9. Government Info & National Identification (SSN, Passport, Driver's License, Tax ID)
    {
        "category": "identification_number",
        "pattern": re.compile(r"\b\d{3}[- ]\d{2}[- ]\d{4}\b"),
        "description": "Formatted Social Security Number (SSN)",
        "level": "CRITICAL",
    },
    {
        "category": "identification_number",
        "pattern": re.compile(r"\b(?:ssn|social\s*security(?:\s*number)?|passport\s*(?:number|num|#|no\.?)?|driver'?s?\s*license(?:\s*(?:number|num|#|no\.?))?|national\s*id(?:\s*(?:number|num|#|no\.?))?|tax\s*id|ein|itin|aadhaar(?:\s*number)?)\s*(?:is|are|:|:=|=|\s)\s*([A-Za-z0-9\-]{5,24})\b", re.IGNORECASE),
        "description": "Government Identification or Passport Number",
        "level": "HIGH",
    },
    # 10. Agency, Company Confidential & Classified Details
    {
        "category": "confidential_business",
        "pattern": re.compile(r"\b(strictly confidential|confidential and proprietary|non-disclosure agreement|trade secret|internal use only|do not distribute|classified|top secret|agency secret|attorney-client privileged|board confidential|proprietary information|sensitive corporate data)\b", re.IGNORECASE),
        "description": "Confidential / Classified Business & Agency Information",
        "level": "HIGH",
    },
    {
        "category": "confidential_business",
        "pattern": re.compile(r"\b(?:salary|compensation|payroll|acquisition\s*price|m&a\s*target|q[1-4]\s*earnings|revenue\s*forecast|merger\s*terms|confidential\s*budget)\s*(?:is|are|:|:=|=|\s)\s*(?:\$|usd|eur|gbp|inr)?\s*[0-9]+[0-9,.]*(?:\s*(?:k|m|b|million|billion|crore))?", re.IGNORECASE),
        "description": "Sensitive Financial or Corporate Metrics",
        "level": "MEDIUM",
    },
]


class AIClient:
    def __init__(self):
        self.base_url = settings.AI_SERVICE_URL.rstrip("/")
        self.timeout = settings.AI_REQUEST_TIMEOUT_SECONDS

    def _analyze_locally(self, text: str) -> AIAnalysisResponse:
        matched_details: List[CategoryDetail] = []
        matched_categories = set()
        highest_level = "LOW"
        level_order = {"LOW": 0, "MEDIUM": 1, "HIGH": 2, "CRITICAL": 3}

        for rule in PATTERNS:
            matches = list(rule["pattern"].finditer(text))
            valid = []
            for m in matches:
                matched_str = m.group(0)
                validator = rule.get("validator")
                if validator:
                    if validator(matched_str):
                        valid.append(matched_str)
                else:
                    valid.append(matched_str)

            if valid:
                cat = rule["category"]
                matched_categories.add(cat)
                rule_level = rule["level"]
                if level_order.get(rule_level, 0) > level_order.get(highest_level, 0):
                    highest_level = rule_level

                matched_details.append(
                    CategoryDetail(
                        category=cat,
                        description=rule["description"],
                        match_count=len(valid),
                        sample_redacted=_redact_sample(valid[0]),
                    )
                )

        if not matched_details:
            # Check high entropy
            words = text.split()
            high_entropy = [w for w in words if len(w) >= 20 and _calculate_entropy(w) > 3.8]
            if high_entropy:
                return AIAnalysisResponse(
                    level="HIGH",
                    confidence=0.85,
                    categories=["api_key"],
                    category_details=[
                        CategoryDetail(
                            category="api_key",
                            description="High-entropy secret token",
                            match_count=len(high_entropy),
                            sample_redacted=_redact_sample(high_entropy[0]),
                        )
                    ],
                    reason="Potential secret token or cryptographic material detected.",
                    recommendation=SecurityRecommendation(
                        view_once=True,
                        max_views=1,
                        expiration_minutes=60,
                        require_verification=True,
                        preset_name="Highly Sensitive",
                    ),
                    metadata={"engine": "embedded_heuristic"},
                )

            return AIAnalysisResponse(
                level="LOW",
                confidence=0.95,
                categories=[],
                category_details=[],
                reason="No sensitive credentials, financial data, or confidential information detected.",
                recommendation=SecurityRecommendation(
                    view_once=False,
                    max_views=None,
                    expiration_minutes=10080,
                    require_verification=False,
                    preset_name="Normal",
                ),
                metadata={"engine": "embedded_heuristic"},
            )

        descs = ", ".join(d.description for d in matched_details[:2])
        if highest_level in ("CRITICAL", "HIGH"):
            return AIAnalysisResponse(
                level=highest_level,
                confidence=0.92,
                categories=list(matched_categories),
                category_details=matched_details,
                reason=f"Sensitive content detected ({descs}). Recommended: View Once + Passcode.",
                recommendation=SecurityRecommendation(
                    view_once=True,
                    max_views=1,
                    expiration_minutes=60,
                    require_verification=True,
                    preset_name="Highly Sensitive",
                ),
                metadata={"engine": "embedded_heuristic"},
            )
        else:
            return AIAnalysisResponse(
                level="MEDIUM",
                confidence=0.85,
                categories=list(matched_categories),
                category_details=matched_details,
                reason=f"Moderate sensitivity content detected ({descs}). Recommended: Set 24h expiration or view limit.",
                recommendation=SecurityRecommendation(
                    view_once=False,
                    max_views=5,
                    expiration_minutes=1440,
                    require_verification=False,
                    preset_name="Private",
                ),
                metadata={"engine": "embedded_heuristic"},
            )

    async def analyze_text(self, subject: Optional[str], content: str) -> AIAnalysisResponse:
        url = f"{self.base_url}/analyze"
        payload = {"subject": subject or "", "content": content}
        full_text = f"{subject or ''}\n{content}".strip()

        # 1. Try remote AI microservice
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(url, json=payload)
                if response.status_code == 200:
                    data = response.json()
                    return AIAnalysisResponse(**data)
        except Exception:
            pass

        # 2. Resilient embedded analysis engine fallback
        return self._analyze_locally(full_text)


ai_client = AIClient()
