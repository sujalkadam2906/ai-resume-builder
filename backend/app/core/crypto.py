"""Server-side symmetric encryption and signed OAuth state helpers."""

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, Optional
from cryptography.fernet import Fernet, InvalidToken

from backend.app.config import settings


def _get_fernet() -> Fernet:
    """Derive a stable 32-byte Fernet key from configuration secret."""
    raw_key = settings.github_token_encryption_key or settings.app_secret_key
    digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
    fernet_key = base64.urlsafe_b64encode(digest)
    return Fernet(fernet_key)


def encrypt_secret(plaintext: str) -> str:
    """Encrypt a sensitive token server-side using Fernet (AES-128-CBC + HMAC-SHA256)."""
    if not plaintext:
        return ""
    token_bytes = _get_fernet().encrypt(plaintext.encode("utf-8"))
    return token_bytes.decode("utf-8")


def decrypt_secret(ciphertext: Optional[str]) -> Optional[str]:
    """Decrypt a stored Fernet-encrypted token. Returns None if invalid or missing."""
    if not ciphertext:
        return None
    try:
        plain_bytes = _get_fernet().decrypt(ciphertext.encode("utf-8"))
        return plain_bytes.decode("utf-8")
    except (InvalidToken, ValueError, TypeError):
        return None


def sign_oauth_state(payload: Dict[str, Any], ttl_seconds: int = 600) -> str:
    """Create an HMAC-SHA256 signed, expiring OAuth state token bound to user_id."""
    data = {
        **payload,
        "nonce": secrets.token_urlsafe(12),
        "exp": int(time.time()) + ttl_seconds,
    }
    raw = json.dumps(data, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(
        settings.app_secret_key.encode("utf-8"),
        b64_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    return f"{b64_payload}.{sig}"


def verify_oauth_state(state: str) -> Optional[Dict[str, Any]]:
    """Verify HMAC-SHA256 signature and expiration of OAuth state. Returns payload or None."""
    if not state or "." not in state:
        return None
    try:
        b64_payload, sig = state.split(".", 1)
        expected_sig = hmac.new(
            settings.app_secret_key.encode("utf-8"),
            b64_payload.encode("ascii"),
            hashlib.sha256,
        ).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return None
        padded = b64_payload + "=" * (-len(b64_payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if int(data.get("exp", 0)) < int(time.time()):
            return None
        return data
    except Exception:
        return None
