"""
Supabase Auth token verification.

The frontend signs users in with supabase-js and sends the access token as
`Authorization: Bearer <jwt>`. We verify it here:
  * asymmetric keys (current Supabase default): fetched from the project's JWKS endpoint
  * legacy HS256 projects: verified with SUPABASE_JWT_SECRET
Only tokens for the `authenticated` audience, issued by this project and unexpired, pass.
"""

import os

import jwt
from fastapi import Header, HTTPException

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
JWT_SECRET = os.getenv("SUPABASE_JWT_SECRET", "")
ISSUER = f"{SUPABASE_URL}/auth/v1" if SUPABASE_URL else None

_jwks = jwt.PyJWKClient(f"{ISSUER}/.well-known/jwks.json", cache_keys=True, lifespan=3600) if ISSUER else None


def _decode(token: str) -> dict:
    header = jwt.get_unverified_header(token)
    alg = header.get("alg")
    options = {"require": ["exp", "sub", "aud"]}
    if alg == "HS256":
        if not JWT_SECRET:
            raise HTTPException(401, "Sign-in is not configured on the server.")
        key = JWT_SECRET
    elif alg in ("RS256", "ES256", "EdDSA") and _jwks:
        key = _jwks.get_signing_key_from_jwt(token).key
    else:
        raise HTTPException(401, "Unsupported sign-in token.")
    return jwt.decode(token, key, algorithms=[alg], audience="authenticated",
                      issuer=ISSUER, options=options, leeway=30)


def _claims(authorization: str | None) -> dict | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Malformed authorization header.")
    try:
        claims = _decode(token)
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Your session has expired. Please sign in again.")
    except Exception:
        raise HTTPException(401, "Invalid sign-in token.")
    if claims.get("role") != "authenticated":
        raise HTTPException(401, "Invalid sign-in token.")
    return claims


def current_user(authorization: str | None = Header(default=None)) -> dict:
    """Dependency: the signed-in user's claims, or 401."""
    claims = _claims(authorization)
    if not claims:
        raise HTTPException(401, "Please sign in.")
    return claims


def optional_user(authorization: str | None = Header(default=None)) -> dict | None:
    """Dependency: claims when a valid token is sent, None for guests."""
    return _claims(authorization)
