import base64
import os
import secrets
import hashlib
from datetime import datetime, timedelta, timezone
from typing import Optional, Dict, Any, Tuple
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import settings

# Initialize Argon2id password hasher
ph = PasswordHasher(
    time_cost=3,
    memory_cost=65536,  # 64 MB
    parallelism=4,
    hash_len=32,
    salt_len=16,
)


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt



def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, Exception):
        return False


def hash_token(token: str) -> str:
    """SHA-256 hash for storing refresh tokens or share link secrets securely."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# JWT Utilities
def create_access_token(user_id: str, email: str, session_id: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": user_id,
        "email": email,
        "sid": session_id,
        "type": "access",
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(user_id: str, session_id: str) -> Tuple[str, datetime]:
    expires_at = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload = {
        "sub": user_id,
        "sid": session_id,
        "type": "refresh",
        "exp": expires_at,
        "iat": datetime.now(timezone.utc),
    }
    raw_token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return raw_token, expires_at


def decode_jwt_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        return payload
    except jwt.PyJWTError:
        return None


# AES-GCM-256 Message Encryption & Decryption
def _get_master_aes_key() -> bytes:
    try:
        key_bytes = bytes.fromhex(settings.AES_MASTER_KEY_HEX)
        if len(key_bytes) == 32:
            return key_bytes
    except Exception:
        pass
    # If invalid or fallback, derive 32-byte key using SHA-256 of the secret string
    return hashlib.sha256(settings.AES_MASTER_KEY_HEX.encode("utf-8")).digest()


def encrypt_message_content(plaintext: str, key_version: str = "v1") -> str:
    """
    Encrypts message text with AES-256-GCM.
    Returns format: "v1:<nonce_base64>:<ciphertext_and_tag_base64>"
    """
    key = _get_master_aes_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)  # 96-bit nonce for GCM
    
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode("utf-8"), None)
    
    nonce_b64 = base64.b64encode(nonce).decode("utf-8")
    ct_b64 = base64.b64encode(ciphertext).decode("utf-8")
    
    return f"{key_version}:{nonce_b64}:{ct_b64}"


def decrypt_message_content(encrypted_payload: str) -> str:
    """
    Decrypts payload formatted as "v1:<nonce_base64>:<ciphertext_and_tag_base64>"
    """
    parts = encrypted_payload.split(":")
    if len(parts) != 3:
        raise ValueError("Invalid encrypted payload format")
    
    version, nonce_b64, ct_b64 = parts
    if version != "v1":
        raise ValueError(f"Unsupported encryption key version: {version}")
    
    nonce = base64.b64decode(nonce_b64)
    ciphertext = base64.b64decode(ct_b64)
    
    key = _get_master_aes_key()
    aesgcm = AESGCM(key)
    
    decrypted_bytes = aesgcm.decrypt(nonce, ciphertext, None)
    return decrypted_bytes.decode("utf-8")


def encrypt_bytes(data: bytes, key_version: str = "v1") -> bytes:
    """Encrypts raw binary data for attachments."""
    key = _get_master_aes_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, data, None)
    # prepend 12-byte nonce
    return nonce + ciphertext


def decrypt_bytes(encrypted_data: bytes) -> bytes:
    """Decrypts raw binary data for attachments."""
    if len(encrypted_data) < 12:
        raise ValueError("Encrypted data too short")
    nonce = encrypted_data[:12]
    ciphertext = encrypted_data[12:]
    key = _get_master_aes_key()
    aesgcm = AESGCM(key)
    return aesgcm.decrypt(nonce, ciphertext, None)
