"""Stateless HS256 JWT authentication, PBKDF2 password hashing, and optional Google ID token verification."""

import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any, Dict, Optional

_JWT_SECRET = os.getenv("JWT_SECRET", "afc-local-dev-jwt-secret-change-in-prod")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + pad)


def hash_password(password: str) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256 and a random 16-byte salt."""
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"pbkdf2_sha256${_b64url_encode(salt)}${_b64url_encode(dk)}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Constant-time verification against a stored PBKDF2 hash."""
    try:
        scheme, salt_b64, dk_b64 = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        salt = _b64url_decode(salt_b64)
        expected = _b64url_decode(dk_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_jwt(payload: Dict[str, Any], expires_hours: int = 24) -> str:
    """Sign an HS256 JWT with iat and exp claims."""
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    claims = {**payload, "iat": now, "exp": now + expires_hours * 3600}
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(claims, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(_JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_jwt(token: str) -> Optional[Dict[str, Any]]:
    """Verify HS256 signature and expiration; return claims dict or None."""
    try:
        parts = token.strip().split(".")
        if len(parts) != 3:
            return None
        h_b64, p_b64, s_b64 = parts
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(_JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(actual_sig, expected_sig):
            return None
        claims = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        if int(claims.get("exp", 0)) < int(time.time()):
            return None
        return claims
    except Exception:
        return None


def verify_google_id_token(id_token: str) -> Optional[Dict[str, Any]]:
    """Verify a Google Identity Services ID token against GOOGLE_CLIENT_ID."""
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    if not client_id or not id_token:
        return None
    try:
        import httpx

        resp = httpx.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
            timeout=8.0,
        )
        if resp.status_code != 200:
            return None
        info = resp.json()
        if info.get("aud") != client_id:
            return None
        if info.get("email_verified") not in (True, "true"):
            return None
        return {
            "email": info.get("email"),
            "name": info.get("name") or str(info.get("email", "")).split("@")[0],
            "picture": info.get("picture"),
        }
    except Exception:
        return None
