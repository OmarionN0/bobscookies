"""Opt-in admin-only BI router.

Not mounted by default. The host application must inject its existing
authentication dependency and SQLAlchemy engine. No unauthenticated fallback.
"""
from typing import Callable
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.engine import Engine

from bi.inventory import list_inventory_balances


def create_inventory_router(*, engine: Engine, authenticate_admin: Callable) -> APIRouter:
    if engine is None or not callable(authenticate_admin):
        raise ValueError("Engine and admin authentication dependency are required")

    router = APIRouter(prefix="/admin/bi", tags=["Business Intelligence"])

    @router.get("/inventory")
    def inventory(_admin=Depends(authenticate_admin)):
        # The injected dependency MUST raise HTTPException on invalid tokens.
        # A None/False return must not silently grant access.
        if _admin is None or _admin is False:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        with engine.connect() as connection:
            return {"ingredients": list_inventory_balances(connection)}

    return router
