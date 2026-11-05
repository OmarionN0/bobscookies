# Shared pytest fixtures for the security-fixes test suite.
#
# IMPORTANT: DATABASE_URL and SECRET_KEY are set BEFORE main/database are
# imported below. python-dotenv's load_dotenv() (called inside both modules)
# never overrides an already-set environment variable, so pre-setting these
# two here means the real .env file is never consulted for them — tests run
# against an isolated throwaway SQLite file and a dummy signing key, never
# the real local dev database or the real JWT secret. No .env file is opened,
# read, or modified by this suite.
import os

TEST_DB_PATH = os.path.join(os.path.dirname(__file__), "test_bobs_cookies.db")
os.environ.setdefault("DATABASE_URL", f"sqlite:///{TEST_DB_PATH}")
os.environ.setdefault("SECRET_KEY", "test-only-signing-key-not-a-real-secret")
# send_branded_email() silently no-ops if this is unset, which would hide
# the HTML-escaping bug this suite tests for. Set a deterministic dummy
# value so tests don't depend on whatever happens to be in the local .env —
# FakeSendGridClient below intercepts every call regardless, so this value
# is never actually used to authenticate with SendGrid.
os.environ.setdefault("SENDGRID_API_KEY", "test-only-dummy-key-not-a-real-secret")

import pytest
import sendgrid
from fastapi.testclient import TestClient

import database
import main


class FakeSendGridClient:
    """Stands in for sendgrid.SendGridAPIClient during tests so no real
    network call is made and no real SENDGRID_API_KEY is ever needed or
    used. Captures every Mail object passed to .send() so a test can
    inspect the actual rendered HTML (e.g. to prove escaping worked)."""
    sent = []

    def __init__(self, *args, **kwargs):
        pass

    def send(self, message):
        FakeSendGridClient.sent.append(message)

        class _Resp:
            status_code = 202

        return _Resp()

    @staticmethod
    def last_html() -> str:
        """The HTML body of the most recently 'sent' message."""
        return FakeSendGridClient.sent[-1].get()["content"][0]["value"]


@pytest.fixture(scope="session", autouse=True)
def _test_schema():
    """Creates the schema once in the isolated test database, and removes
    the file afterward so repeated test runs start fresh and nothing is
    left behind in the working tree."""
    database.Base.metadata.create_all(bind=database.engine)
    yield
    database.engine.dispose()
    if os.path.exists(TEST_DB_PATH):
        os.remove(TEST_DB_PATH)


@pytest.fixture(autouse=True)
def _clean_tables():
    """Empties every table after each test so tests don't leak state into
    one another (e.g. a username registered in one test colliding with
    another). Runs as teardown so the very first test still starts against
    the freshly-created empty schema from _test_schema above."""
    yield
    db = database.SessionLocal()
    try:
        for table in reversed(database.Base.metadata.sorted_tables):
            db.execute(table.delete())
        db.commit()
    finally:
        db.close()


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    """The rate limiter (Fix 3) keeps its counters in process memory, shared
    across every test in this run — without resetting, a test late in the
    suite inherits whatever's left of an earlier test's budget (same
    TestClient "IP" throughout) and gets a spurious 429. Runs before AND
    after so a test that itself exercises rate limiting doesn't leak its
    state into the next one either."""
    main.limiter.reset()
    yield
    main.limiter.reset()


@pytest.fixture(autouse=True)
def fake_sendgrid(monkeypatch):
    """Applied to every test automatically — no test can accidentally send
    a real email, regardless of which endpoint it exercises."""
    FakeSendGridClient.sent = []
    monkeypatch.setattr(sendgrid, "SendGridAPIClient", FakeSendGridClient)
    return FakeSendGridClient


@pytest.fixture
def client():
    # Deliberately NOT used as `with TestClient(...) as c:` — that form runs
    # FastAPI's startup event, which starts the real APScheduler background
    # jobs (bake list / daily / weekly / monthly reports). Plain
    # instantiation skips lifespan entirely, which is what we want for an
    # HTTP-request-level test suite.
    return TestClient(main.app)


@pytest.fixture
def db():
    session = database.SessionLocal()
    try:
        yield session
    finally:
        session.close()
