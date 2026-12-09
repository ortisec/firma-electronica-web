from datetime import UTC, datetime, timedelta

import jwt as pyjwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException

from app.api import deps
from app.core.config import Settings


def _key_pair():
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return private, private.public_key()


def _token(private_key, *, audience: str = "firma", issuer: str = "https://idp.test") -> str:
    now = datetime.now(UTC)
    return pyjwt.encode(
        {
            "sub": "user-123",
            "tenant": "acme",
            "tenant_name": "ACME",
            "email": "ana@acme.test",
            "name": "Ana Perez",
            "aud": audience,
            "iss": issuer,
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        private_key,
        algorithm="RS256",
        headers={"kid": "test-key"},
    )


def _settings(**overrides) -> Settings:
    data = {
        "auth_mode": "jwt",
        "jwks_url": "https://idp.test/jwks",
        "jwt_audience": "firma",
        "jwt_issuer": "https://idp.test",
    }
    data.update(overrides)
    return Settings(**data)


def _patch_jwks(monkeypatch, public_key) -> None:
    class SigningKey:
        key = public_key

    class Client:
        def get_signing_key_from_jwt(self, token: str) -> SigningKey:
            assert token
            return SigningKey()

    monkeypatch.setattr(deps, "_jwks_client", lambda url: Client())


def test_decode_token_returns_claims(monkeypatch) -> None:
    private, public = _key_pair()
    _patch_jwks(monkeypatch, public)

    claims = deps._decode_token(_token(private), _settings())

    assert claims["sub"] == "user-123"
    assert claims["tenant"] == "acme"


def test_decode_rejects_wrong_audience(monkeypatch) -> None:
    private, public = _key_pair()
    _patch_jwks(monkeypatch, public)

    with pytest.raises(HTTPException) as error:
        deps._decode_token(_token(private, audience="otra"), _settings())

    assert error.value.status_code == 401


def test_decode_requires_jwks_url(monkeypatch) -> None:
    private, _ = _key_pair()

    with pytest.raises(HTTPException) as error:
        deps._decode_token(_token(private), _settings(jwks_url=""))

    assert error.value.status_code == 500
