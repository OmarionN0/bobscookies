from types import SimpleNamespace
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from bi.auth import make_admin_dependency


def test_bearer_admin_dependency_rejects_missing_invalid_and_nonadmin():
    def get_db():
        yield object()

    def verify_token(token, db):
        if token == "admin":
            return SimpleNamespace(isAdmin=True)
        if token == "customer":
            return SimpleNamespace(isAdmin=False)
        raise HTTPException(status_code=401, detail="Invalid token")

    from fastapi import Depends
    app = FastAPI()
    auth = make_admin_dependency(verify_token=verify_token, get_db=get_db)

    @app.get("/private")
    def private(user=Depends(auth)):
        return {"ok": True}

    client = TestClient(app)
    assert client.get("/private").status_code == 401
    assert client.get("/private?token=admin").status_code == 401
    assert client.get("/private", headers={"Authorization": "Bearer invalid"}).status_code == 401
    assert client.get("/private", headers={"Authorization": "Bearer customer"}).status_code == 403
    assert client.get("/private", headers={"Authorization": "Bearer admin"}).json() == {"ok": True}
