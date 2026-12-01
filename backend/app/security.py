import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import jwt

from .config import get_settings

ALGO = "HS256"
TOKEN_PREFIX = "vh_"


def create_jwt(user_id: int) -> str:
    s = get_settings()
    payload = {"sub": str(user_id), "exp": datetime.now(UTC) + timedelta(hours=s.jwt_expire_hours)}
    return jwt.encode(payload, s.jwt_secret, algorithm=ALGO)


def decode_jwt(token: str) -> int | None:
    try:
        data = jwt.decode(token, get_settings().jwt_secret, algorithms=[ALGO])
        return int(data["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def new_api_token() -> tuple[str, str, str]:
    """Renvoie (jeton en clair, préfixe affichable, empreinte stockée)."""
    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    return token, token[:8], hash_token(token)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_state() -> str:
    return secrets.token_urlsafe(24)
