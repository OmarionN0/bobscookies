from fastapi import FastAPI, HTTPException, Header
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, insert
from sqlalchemy.pool import StaticPool

from bi.api import create_inventory_router
from bi.schema import metadata, ingredients


def test_inventory_api_rejects_unauthorized_and_returns_authorized_balances():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    metadata.create_all(engine)
    with engine.begin() as conn:
        conn.execute(insert(ingredients).values(name="Flour", base_unit="g", reorder_threshold=100))

    def admin_only(authorization: str | None = Header(default=None)):
        if authorization != "Bearer test-admin-token":
            raise HTTPException(status_code=401, detail="Unauthorized")
        return {"role": "admin"}

    app = FastAPI()
    app.include_router(create_inventory_router(engine=engine, authenticate_admin=admin_only))
    client = TestClient(app)
    try:
        assert client.get("/admin/bi/inventory").status_code == 401
        assert client.get("/admin/bi/inventory", headers={"Authorization": "Bearer wrong"}).status_code == 401
        response = client.get("/admin/bi/inventory", headers={"Authorization": "Bearer test-admin-token"})
        assert response.status_code == 200
        assert response.json()["ingredients"][0]["name"] == "Flour"
    finally:
        engine.dispose()


def test_router_fails_closed_on_missing_admin_dependency():
    from pytest import raises
    with raises(ValueError):
        create_inventory_router(engine=None, authenticate_admin=None)
