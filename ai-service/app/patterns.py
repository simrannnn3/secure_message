import re
import math
from typing import List, Dict, Any, Tuple
from app.schemas import DetectedCategory, CategoryDetail


def luhn_checksum(card_number: str) -> bool:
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


def calculate_entropy(text: str) -> float:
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


def redact_sample(sample: str) -> str:
    cleaned = sample.strip()
    if len(cleaned) <= 4:
        return "****"
    if len(cleaned) <= 8:
        return cleaned[:2] + "****" + cleaned[-1:]
    return cleaned[:3] + "..." + cleaned[-3:]


# Compiled patterns with categories and severity weight
PATTERN_DEFINITIONS: List[Dict[str, Any]] = [
    # 1. Cryptographic Private Keys & Certificates
    {
        "category": DetectedCategory.PRIVATE_KEY,
        "pattern": re.compile(
            r"-----BEGIN (?:RSA|DSA|EC|OPENSSH|PGP|ENCRYPTED|PRIVATE)?\s*KEY-----[\s\S]*?-----END (?:RSA|DSA|EC|OPENSSH|PGP|ENCRYPTED|PRIVATE)?\s*KEY-----",
            re.IGNORECASE,
        ),
        "description": "Cryptographic Private Key or Certificate",
        "weight": 1.0,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.PRIVATE_KEY,
        "pattern": re.compile(
            r"(?:ssh-rsa|ssh-dss|ecdsa-sha2-nistp256|ssh-ed25519)\s+[A-Za-z0-9+/]+={0,2}",
            re.IGNORECASE,
        ),
        "description": "SSH Key Material",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    # 2. Passwords, PINs, Logins & Credentials (including 'password is ...', 'pin is ...', 'my password = ...')
    {
        "category": DetectedCategory.PASSWORD,
        "pattern": re.compile(
            r"\b(?:(?:my|the|admin|root|login|user|account|secret|master|db|database)?\s*(?:password|passwd|pwd|passcode|pass\s*code|pin|security\s*pin|atm\s*pin))\s*(?:is|are|:|:=|=|\s)\s*([^\s\r\n]{3,64})",
            re.IGNORECASE,
        ),
        "description": "Plaintext Password, PIN, or Passcode",
        "weight": 0.95,
        "base_level": "HIGH",
    },
    {
        "category": DetectedCategory.PASSWORD,
        "pattern": re.compile(
            r"\b(?:db_password|database_password|mysql_pwd|postgres_password|redis_password|auth_pass)\s*(?:is|are|:|:=|=|\s)\s*([^\s\r\n]{3,64})",
            re.IGNORECASE,
        ),
        "description": "Database Connection Credential",
        "weight": 1.0,
        "base_level": "CRITICAL",
    },
    # 3. AWS Credentials
    {
        "category": DetectedCategory.API_KEY,
        "pattern": re.compile(r"\b(AKIA|ASIA|AROA|AIPA)[0-9A-Z]{16}\b"),
        "description": "AWS Access Key ID",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.API_KEY,
        "pattern": re.compile(
            r"(?:aws_secret_access_key|aws_secret_key|secret_access_key)\s*(?:is|are|:|:=|=|\s)\s*([A-Za-z0-9/+=]{40})",
            re.IGNORECASE,
        ),
        "description": "AWS Secret Access Key",
        "weight": 1.0,
        "base_level": "CRITICAL",
    },
    # 4. GitHub / GitLab / Stripe / Slack / OpenAI / Cloud Keys
    {
        "category": DetectedCategory.API_KEY,
        "pattern": re.compile(
            r"\b(ghp_[A-Za-z0-9_]{36}|github_pat_[A-Za-z0-9_]{82}|gho_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_\-]{20,})\b"
        ),
        "description": "GitHub/GitLab Personal Access Token",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.API_KEY,
        "pattern": re.compile(
            r"\b(sk[-_][a-zA-Z0-9_\-]{16,64}|sk-proj-[a-zA-Z0-9_\-]{30,}|sk_live_[0-9a-zA-Z]{16,}|rk_live_[0-9a-zA-Z]{16,})\b"
        ),
        "description": "OpenAI / Stripe Production Secret Key",
        "weight": 1.0,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.API_KEY,
        "pattern": re.compile(
            r"\b(xoxb-[0-9]{11,13}-[0-9]{11,13}-[a-zA-Z0-9]{24}|xoxp-[0-9]{11,13}-[0-9]{11,13}-[a-zA-Z0-9]{24})\b"
        ),
        "description": "Slack API / Bot Token",
        "weight": 0.9,
        "base_level": "HIGH",
    },
    # 5. JSON Web Tokens (JWT) & Auth Credentials
    {
        "category": DetectedCategory.AUTH_CREDENTIAL,
        "pattern": re.compile(
            r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b"
        ),
        "description": "JSON Web Token (JWT)",
        "weight": 0.9,
        "base_level": "HIGH",
    },
    # 6. Generic API Keys & Secrets ('api key is ...', 'secret key: ...')
    {
        "category": DetectedCategory.API_KEY,
        "pattern": re.compile(
            r"\b(?:(?:my|the|prod|production|dev|test|app|client|master|encryption|signing)?\s*(?:api[_\-\s]?key|api[_\-\s]?secret|secret[_\-\s]?key|access[_\-\s]?token|auth[_\-\s]?token|bearer[_\-\s]?token|client[_\-\s]?secret|app[_\-\s]?secret|master[_\-\s]?key|private[_\-\s]?token))\s*(?:is|are|:|:=|=|\s)\s*([a-zA-Z0-9_\-\.\/+=]{8,128})",
            re.IGNORECASE,
        ),
        "description": "API Key or Access Secret",
        "weight": 0.9,
        "base_level": "HIGH",
    },
    # 7. Bank Accounts, Routing Numbers & Banking Credentials
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b(?:(?:bank\s*)?account\s*(?:number|num|#|no\.?)?|checking\s*account|savings\s*account|bank\s*acc)\s*(?:is|are|:|:=|=|\s)\s*([0-9\-]{6,24})\b",
            re.IGNORECASE,
        ),
        "description": "Bank Account Number",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b(?:(?:aba\s*)?routing\s*(?:number|num|#|no\.?)?|transit\s*number|sort\s*code)\s*(?:is|are|:|:=|=|\s)\s*([0-9\-]{6,12})\b",
            re.IGNORECASE,
        ),
        "description": "Bank Routing / Sort Code",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b(?:swift\s*(?:code|bic)?|bic\s*(?:code)?)\s*(?:is|are|:|:=|=|\s)\s*([A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b",
            re.IGNORECASE,
        ),
        "description": "Bank SWIFT / BIC Code",
        "weight": 0.9,
        "base_level": "HIGH",
    },
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b[A-Z]{2}[0-9]{2}(?:[ ]?[0-9]{4}){4,7}(?:[ ]?[0-9]{1,4})?\b"
        ),
        "description": "International Bank Account Number (IBAN)",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    # 8. Credit & Debit Cards + CVV/CVC Codes
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|6(?:011|5[0-9][0-9])[0-9]{12}|3[47][0-9]{13}|3(?:0[0-5]|[68][0-9])[0-9]{11})\b"
        ),
        "description": "Credit Card Number (Visa, Mastercard, Amex, Discover)",
        "weight": 0.95,
        "base_level": "CRITICAL",
        "validator": luhn_checksum,
    },
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b(?:4[0-9]{3}[\s\-][0-9]{4}[\s\-][0-9]{4}[\s\-][0-9]{4}|5[1-5][0-9]{2}[\s\-][0-9]{4}[\s\-][0-9]{4}[\s\-][0-9]{4})\b"
        ),
        "description": "Formatted Credit Card Number",
        "weight": 0.95,
        "base_level": "CRITICAL",
        "validator": luhn_checksum,
    },
    {
        "category": DetectedCategory.FINANCIAL_INFO,
        "pattern": re.compile(
            r"\b(?:cvv|cvc|cvv2|cvc2|card\s*security\s*code|security\s*code|card\s*verification)\s*(?:is|are|:|:=|=|\s)\s*([0-9]{3,4})\b",
            re.IGNORECASE,
        ),
        "description": "Credit Card CVV/CVC Code",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    # 9. Government Info & National Identification (SSN, Passport, Driver's License, Tax ID)
    {
        "category": DetectedCategory.ID_NUMBER,
        "pattern": re.compile(r"\b\d{3}[- ]\d{2}[- ]\d{4}\b"),
        "description": "Formatted Social Security Number (SSN)",
        "weight": 0.95,
        "base_level": "CRITICAL",
    },
    {
        "category": DetectedCategory.ID_NUMBER,
        "pattern": re.compile(
            r"\b(?:ssn|social\s*security(?:\s*number)?|passport\s*(?:number|num|#|no\.?)?|driver'?s?\s*license(?:\s*(?:number|num|#|no\.?))?|national\s*id(?:\s*(?:number|num|#|no\.?))?|tax\s*id|ein|itin|aadhaar(?:\s*number)?)\s*(?:is|are|:|:=|=|\s)\s*([A-Za-z0-9\-]{5,24})\b",
            re.IGNORECASE,
        ),
        "description": "Government Identification or Passport Number",
        "weight": 0.9,
        "base_level": "HIGH",
    },
    # 10. Agency, Company Confidential & Classified Details
    {
        "category": DetectedCategory.CONFIDENTIAL_BUSINESS,
        "pattern": re.compile(
            r"\b(strictly confidential|confidential and proprietary|non-disclosure agreement|trade secret|internal use only|do not distribute|classified|top secret|agency secret|attorney-client privileged|board confidential|proprietary information|sensitive corporate data)\b",
            re.IGNORECASE,
        ),
        "description": "Confidential / Classified Business & Agency Information",
        "weight": 0.85,
        "base_level": "HIGH",
    },
    {
        "category": DetectedCategory.CONFIDENTIAL_BUSINESS,
        "pattern": re.compile(
            r"\b(?:salary|compensation|payroll|acquisition\s*price|m&a\s*target|q[1-4]\s*earnings|revenue\s*forecast|merger\s*terms|confidential\s*budget)\s*(?:is|are|:|:=|=|\s)\s*(?:\$|usd|eur|gbp|inr)?\s*[0-9]+[0-9,.]*(?:\s*(?:k|m|b|million|billion|crore))?",
            re.IGNORECASE,
        ),
        "description": "Sensitive Financial or Corporate Metrics",
        "weight": 0.8,
        "base_level": "MEDIUM",
    },
    # 11. Phone Numbers
    {
        "category": DetectedCategory.PHONE_NUMBER,
        "pattern": re.compile(
            r"(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b"
        ),
        "description": "Phone Number",
        "weight": 0.5,
        "base_level": "MEDIUM",
    },
    # 12. Email Addresses
    {
        "category": DetectedCategory.EMAIL,
        "pattern": re.compile(
            r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b"
        ),
        "description": "Email Address",
        "weight": 0.4,
        "base_level": "LOW",
    },
]


def scan_patterns(text: str) -> List[CategoryDetail]:
    details: List[CategoryDetail] = []
    seen_categories: Dict[str, CategoryDetail] = {}

    for rule in PATTERN_DEFINITIONS:
        matches = list(rule["pattern"].finditer(text))
        valid_matches = []
        for m in matches:
            matched_str = m.group(0)
            validator = rule.get("validator")
            if validator:
                if validator(matched_str):
                    valid_matches.append(matched_str)
            else:
                valid_matches.append(matched_str)

        if valid_matches:
            category = rule["category"]
            sample = redact_sample(valid_matches[0])
            cat_key = f"{category.value}_{rule['description']}"
            if cat_key not in seen_categories:
                detail = CategoryDetail(
                    category=category,
                    description=rule["description"],
                    match_count=len(valid_matches),
                    sample_redacted=sample,
                )
                seen_categories[cat_key] = detail
                details.append(detail)
            else:
                seen_categories[cat_key].match_count += len(valid_matches)

    return details
