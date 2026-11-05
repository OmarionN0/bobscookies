# Fix 2: /admin/verify-2fa had no limit on wrong-code guesses — a 6-digit
# code (1,000,000 possibilities) with no attempt limit and a 10-minute
# expiry is small enough to brute-force within that window. After
# MAX_2FA_ATTEMPTS (5) wrong guesses, the code must lock (used=True) and
# even the *correct* code must then be rejected, forcing a fresh /login.

import database


def _make_admin_and_request_code(client, db, username="admin2fatest"):
    """Registers a user, promotes them to admin directly via the DB (there's
    no self-service way to do this through the API, as expected), then logs
    in to trigger the real /login -> 2FA-code-generation path. Returns the
    real 6-digit code by reading it back from the DB (same row /login just
    created) rather than parsing the faked email, since the point of this
    test is the attempt-limiting logic, not email delivery."""
    client.post("/register", json={
        "username": username,
        "email": f"{username}@example.com",
        "password": "longenoughpassword",
        "phonenumber": "6625550100",
        "birthday": "2000-01-01",
        "termsAccepted": True,
        "marketingOptIn": False,
    })
    user = db.query(database.UserModel).filter(database.UserModel.username == username).first()
    user.isAdmin = True
    db.commit()

    resp = client.post("/login", json={"identifier": username, "password": "longenoughpassword"})
    assert resp.status_code == 200
    assert resp.json().get("requires_2fa") is True

    record = (
        db.query(database.TwoFactorCodeModel)
        .filter(database.TwoFactorCodeModel.username == username, database.TwoFactorCodeModel.used == False)
        .order_by(database.TwoFactorCodeModel.id.desc())
        .first()
    )
    assert record is not None
    return record.code


def test_correct_code_still_works_normally(client, db):
    """Sanity check — the happy path must be untouched by this fix."""
    username = "admin2fahappy"
    code = _make_admin_and_request_code(client, db, username)

    resp = client.post("/admin/verify-2fa", json={"username": username, "code": code})
    assert resp.status_code == 200
    body = resp.json()
    assert body["message"] == "Verification successful"
    assert body["token"]


def test_five_wrong_codes_locks_it_and_blocks_the_real_code(client, db):
    username = "admin2falockout"
    real_code = _make_admin_and_request_code(client, db, username)
    wrong_code = "000000" if real_code != "000000" else "111111"

    for attempt in range(1, 5):
        resp = client.post("/admin/verify-2fa", json={"username": username, "code": wrong_code})
        assert resp.status_code == 200
        body = resp.json()
        assert "error" in body
        assert body.get("locked") is not True, f"locked too early, on attempt {attempt}"

    # 5th wrong guess — now it locks.
    resp = client.post("/admin/verify-2fa", json={"username": username, "code": wrong_code})
    body = resp.json()
    assert body.get("locked") is True
    assert "log in again" in body["error"].lower()

    # The REAL code must now also be rejected — the lock isn't just "reject
    # this specific wrong guess forever," it invalidates the whole code.
    resp = client.post("/admin/verify-2fa", json={"username": username, "code": real_code})
    body = resp.json()
    assert "token" not in body
    assert "error" in body


def test_attempt_counter_is_per_code_not_shared_across_admins(client, db):
    """One admin's wrong guesses must never lock a DIFFERENT admin's code."""
    code_a = _make_admin_and_request_code(client, db, "admin2fa_a")
    code_b = _make_admin_and_request_code(client, db, "admin2fa_b")

    for _ in range(4):
        client.post("/admin/verify-2fa", json={"username": "admin2fa_a", "code": "000000"})

    # admin_b's code must still work fine — unaffected by admin_a's guesses.
    resp = client.post("/admin/verify-2fa", json={"username": "admin2fa_b", "code": code_b})
    assert resp.status_code == 200
    assert resp.json().get("token")
