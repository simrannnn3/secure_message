import pytest
from app.analyzer import analyzer
from app.schemas import AnalysisRequest, SensitivityLevel, DetectedCategory


@pytest.mark.asyncio
async def test_low_sensitivity_message():
    req = AnalysisRequest(
        subject="Meeting Tomorrow",
        content="Hey Bob, let's meet at 10 AM at the cafeteria to discuss the new design sprint."
    )
    res = await analyzer.analyze(req)
    assert res.level == SensitivityLevel.LOW
    assert res.recommendation.preset_name == "Normal"
    assert res.recommendation.view_once is False
    assert res.recommendation.require_verification is False


@pytest.mark.asyncio
async def test_api_key_detection():
    req = AnalysisRequest(
        subject="Server Key",
        content="Here is the production key: sk-proj-1234567890abcdefghijklmnopqrstuvwxyz1234567890"
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.API_KEY.value in res.categories
    assert res.recommendation.view_once is True
    assert res.recommendation.require_verification is True


@pytest.mark.asyncio
async def test_password_detection():
    req = AnalysisRequest(
        subject="Database Credentials",
        content="Database credentials are username: admin and password: SuperSecretMasterPassword!2026"
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.PASSWORD.value in res.categories
    assert res.recommendation.view_once is True


@pytest.mark.asyncio
async def test_natural_language_password_detection():
    # User's exact case: "MY password is 345678"
    req = AnalysisRequest(
        subject="BANK",
        content="MY password is 345678"
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.PASSWORD.value in res.categories
    assert res.recommendation.view_once is True
    assert res.recommendation.require_verification is True


@pytest.mark.asyncio
async def test_credit_card_detection():
    # Valid test visa card that passes Luhn
    req = AnalysisRequest(
        subject="Billing update",
        content="Please charge my card 4532015112830366 with CVV: 894"
    )
    res = await analyzer.analyze(req)
    assert res.level == SensitivityLevel.CRITICAL
    assert DetectedCategory.FINANCIAL_INFO.value in res.categories
    assert res.recommendation.view_once is True
    assert res.recommendation.require_verification is True


@pytest.mark.asyncio
async def test_bank_credentials_detection():
    req = AnalysisRequest(
        subject="Wire Instructions",
        content="Wire transfer: bank account number is 9876543210 and routing number is 123456789"
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.FINANCIAL_INFO.value in res.categories
    assert res.recommendation.view_once is True
    assert res.recommendation.require_verification is True


@pytest.mark.asyncio
async def test_government_info_detection():
    req = AnalysisRequest(
        subject="Travel Documents",
        content="Here is my ID: passport number is A98765432"
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.ID_NUMBER.value in res.categories


@pytest.mark.asyncio
async def test_ssn_detection():
    req = AnalysisRequest(
        subject="Identity Verification",
        content="My SSN is 987-65-4320. Please verify my account."
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.ID_NUMBER.value in res.categories


@pytest.mark.asyncio
async def test_confidential_business_detection():
    req = AnalysisRequest(
        subject="Project Titan",
        content="This document is STRICTLY CONFIDENTIAL and subject to a Non-Disclosure Agreement. Target acquisition revenue forecast: $45 million."
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.MEDIUM, SensitivityLevel.HIGH]
    assert DetectedCategory.CONFIDENTIAL_BUSINESS.value in res.categories


@pytest.mark.asyncio
async def test_agency_classified_detection():
    req = AnalysisRequest(
        subject="Operation Brief",
        content="TOP SECRET agency memorandum: internal use only and do not distribute."
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.CONFIDENTIAL_BUSINESS.value in res.categories


@pytest.mark.asyncio
async def test_cvv_contextual_detection():
    req = AnalysisRequest(
        subject="Payment Info",
        content="The CVV is 541"
    )
    res = await analyzer.analyze(req)
    assert res.level in [SensitivityLevel.HIGH, SensitivityLevel.CRITICAL]
    assert DetectedCategory.FINANCIAL_INFO.value in res.categories
    assert res.recommendation.view_once is True
    assert res.recommendation.require_verification is True
