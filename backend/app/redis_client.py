import json
import logging
import secrets
from typing import Optional, Tuple
import redis.asyncio as aioredis
from app.config import settings

logger = logging.getLogger(__name__)


class RedisService:
    def __init__(self):
        self.client: Optional[aioredis.Redis] = None
        self._in_memory_store = {}
        self._in_memory_ttls = {}

    async def connect(self):
        try:
            self.client = aioredis.from_url(
                settings.REDIS_URL,
                encoding="utf-8",
                decode_responses=True,
                socket_timeout=5,
            )
            await self.client.ping()
            logger.info("Connected to Redis server successfully.")
        except Exception as e:
            logger.warning(
                f"Could not connect to Redis at {settings.REDIS_URL} ({e}). Falling back to local in-memory state."
            )
            self.client = None

    async def disconnect(self):
        if self.client:
            await self.client.aclose()
            logger.info("Disconnected from Redis.")

    async def set(self, key: str, value: str, ex: Optional[int] = None):
        if self.client:
            try:
                await self.client.set(key, value, ex=ex)
                return
            except Exception as e:
                logger.error(f"Redis set error: {e}")
        # In-memory fallback
        import time
        self._in_memory_store[key] = value
        if ex:
            self._in_memory_ttls[key] = time.time() + ex
        else:
            self._in_memory_ttls.pop(key, None)

    async def get(self, key: str) -> Optional[str]:
        if self.client:
            try:
                return await self.client.get(key)
            except Exception as e:
                logger.error(f"Redis get error: {e}")
        # In-memory fallback
        import time
        if key in self._in_memory_store:
            exp = self._in_memory_ttls.get(key)
            if exp and time.time() > exp:
                del self._in_memory_store[key]
                self._in_memory_ttls.pop(key, None)
                return None
            return self._in_memory_store.get(key)
        return None

    async def delete(self, key: str):
        if self.client:
            try:
                await self.client.delete(key)
                return
            except Exception as e:
                logger.error(f"Redis delete error: {e}")
        self._in_memory_store.pop(key, None)
        self._in_memory_ttls.pop(key, None)

    async def expire(self, key: str, seconds: int):
        if self.client:
            try:
                await self.client.expire(key, seconds)
                return
            except Exception as e:
                logger.error(f"Redis expire error: {e}")
        import time
        if key in self._in_memory_store:
            self._in_memory_ttls[key] = time.time() + seconds

    async def incr(self, key: str) -> int:
        if self.client:
            try:
                return await self.client.incr(key)
            except Exception as e:
                logger.error(f"Redis incr error: {e}")
        val = int(self._in_memory_store.get(key, 0)) + 1
        self._in_memory_store[key] = str(val)
        return val

    # Rate limiting helper
    async def check_rate_limit(
        self, key: str, max_requests: int, window_seconds: int
    ) -> Tuple[bool, int]:
        rate_key = f"ratelimit:{key}"
        current = await self.incr(rate_key)
        if current == 1:
            await self.expire(rate_key, window_seconds)
        if current > max_requests:
            return False, current
        return True, current

    # OTP Storage & Verification Helpers
    async def store_otp(self, message_id: str, identifier: str) -> str:
        """
        Generates and stores 6-digit cryptographically secure OTP with 5-minute expiry and sets attempt counter
        """
        otp = str(secrets.randbelow(900000) + 100000)
        otp_key = f"otp:{message_id}:{identifier}"
        attempts_key = f"otp_attempts:{message_id}:{identifier}"
        
        await self.set(otp_key, otp, ex=settings.OTP_EXPIRE_SECONDS)
        await self.set(attempts_key, "0", ex=settings.OTP_EXPIRE_SECONDS)
        return otp

    async def verify_otp(self, message_id: str, identifier: str, user_otp: str) -> bool:
        success, _, _ = await self.verify_otp_detailed(message_id, identifier, user_otp)
        return success

    async def verify_otp_detailed(self, message_id: str, identifier: str, user_otp: str) -> Tuple[bool, str, int]:
        """
        Validates OTP against Redis state.
        Returns (success: bool, reason: str, remaining_attempts: int)
        """
        otp_key = f"otp:{message_id}:{identifier}"
        attempts_key = f"otp_attempts:{message_id}:{identifier}"

        stored_otp = await self.get(otp_key)
        if not stored_otp:
            return False, "EXPIRED_OR_NOT_FOUND", 0

        attempts = await self.incr(attempts_key)
        if attempts > settings.OTP_MAX_ATTEMPTS:
            # Delete OTP upon exceeding maximum attempts
            await self.delete(otp_key)
            return False, "MAX_ATTEMPTS_EXCEEDED", 0

        if stored_otp.strip() == user_otp.strip():
            # Consume OTP immediately
            await self.delete(otp_key)
            await self.delete(attempts_key)
            # Store temporary verification ticket valid for 2 minutes to allow reading message
            ticket_key = f"verified_ticket:{message_id}:{identifier}"
            await self.set(ticket_key, "1", ex=120)
            return True, "SUCCESS", settings.OTP_MAX_ATTEMPTS

        remaining = max(0, settings.OTP_MAX_ATTEMPTS - attempts)
        if remaining == 0:
            await self.delete(otp_key)
            return False, "MAX_ATTEMPTS_EXCEEDED", 0

        return False, "INCORRECT", remaining

    async def is_ticket_verified(self, message_id: str, identifier: str) -> bool:
        ticket_key = f"verified_ticket:{message_id}:{identifier}"
        val = await self.get(ticket_key)
        return val == "1"

    # PubSub broadcast
    async def publish_event(self, channel: str, message_data: dict):
        payload = json.dumps(message_data)
        if self.client:
            try:
                await self.client.publish(channel, payload)
                return
            except Exception as e:
                logger.error(f"Redis publish error: {e}")
        # When using in-memory mode, we also call the local websocket manager directly
        from app.websocket.manager import ws_manager
        if channel.startswith("user:"):
            user_id = channel.split(":", 1)[1]
            await ws_manager.send_personal_message(user_id, message_data)
        else:
            await ws_manager.broadcast_all(message_data)


redis_service = RedisService()
