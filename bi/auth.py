"""Adapter for the existing Bob's Cookies JWT and admin model.

Pass the application's verify_token and get_db callables at integration time.
No credentials are accepted in query strings.
"""
from typing import Callable
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

_bearer = HTTPBearer(auto_error=False)


def make_admin_dependency(*, verify_token: Callable, get_db: Callable):
    if not callable(verify_token) or not callable(get_db):
        raise ValueError("Both verify_token and get_db must be provided")

    def authenticate_admin(
        credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
        db=Depends(get_db),
    ):
        if credentials is None or credentials.scheme.lower() != "bearer":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Bearer token required")
        # Existing verify_token raises 401 on malformed/expired/revoked JWTs.
        user = verify_token(credentials.credentials, db)
        if user is None or not getattr(user, "isAdmin", False):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
        return user

    return authenticate_admin
