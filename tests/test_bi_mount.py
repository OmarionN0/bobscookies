"""Smoke-test BI feature gating in the real FastAPI application.

Runs in a subprocess with a disposable SQLite database so the app's module
level startup/seed logic never touches a developer or production database.
"""
import os
import subprocess
import sys


def _probe_app(tmp_path, enabled: bool):
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{tmp_path / ('enabled.db' if enabled else 'disabled.db')}"
    env["SECRET_KEY"] = "test-only-bi-mount-secret"
    env["SENDGRID_API_KEY"] = "test-only-no-email"
    env["BI_INVENTORY_ENABLED"] = "true" if enabled else "false"
    code = """
from fastapi.testclient import TestClient
from main import app
routes = {r.path for r in app.routes}
enabled = '/admin/bi/inventory' in routes
if enabled:
    response = TestClient(app).get('/admin/bi/inventory')
    assert response.status_code == 401, response.text
print('MOUNTED' if enabled else 'DISABLED')
"""
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=os.getcwd(),
        env=env,
        text=True,
        capture_output=True,
        timeout=60,
        check=True,
    )
    return result.stdout


def test_bi_route_disabled_by_default(tmp_path):
    assert "DISABLED" in _probe_app(tmp_path, False)


def test_bi_route_enabled_requires_auth(tmp_path):
    assert "MOUNTED" in _probe_app(tmp_path, True)
