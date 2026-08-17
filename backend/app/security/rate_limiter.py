from functools import wraps
from typing import Callable, Optional
from fastapi import Request, HTTPException, status
from app.config import settings
from app.redis_client import redis_service
from app.security.audit import get_client_ip


class RateLimiter:
    def __init__(self, requests: int, window_seconds: int, scope: str = "default"):
        self.requests = requests
        self.window_seconds = window_seconds
        self.scope = scope

    async def __call__(self, request: Request):
        if settings.ENVIRONMENT == "testing":
            return
        ip = get_client_ip(request) or "unknown"
        # Key combines scope, path and IP
        key = f"{self.scope}:{request.url.path}:{ip}"
        allowed, current = await redis_service.check_rate_limit(
            key, self.requests, self.window_seconds
        )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded. Try again in {self.window_seconds} seconds.",
                headers={"Retry-After": str(self.window_seconds)},
            )


# Predefined rate limiters for routes
rate_limit_auth_login = RateLimiter(requests=5, window_seconds=60, scope="login")
rate_limit_auth_register = RateLimiter(requests=5, window_seconds=60, scope="register")
rate_limit_otp_requests = RateLimiter(requests=5, window_seconds=180, scope="otp")
rate_limit_ai_analyze = RateLimiter(requests=30, window_seconds=60, scope="ai")
rate_limit_share_access = RateLimiter(requests=20, window_seconds=60, scope="share")
