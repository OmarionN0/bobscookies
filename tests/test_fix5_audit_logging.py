# Fix 5: failed logins and admin 2FA attempts (success and failure) must be
# recorded in the existing audit log (AuditLog / log_action), including IP —
# and must NEVER include the actual password or 2FA code value.

import database


def _register(client, username="audituser"):
    client.post("/register", json={
        "username": username, "email": f"{username}@example.com",
        "password": "longenoughpassword", "phonenumber": "6625550100",
        "birthday": "2000-01-01", "termsAccepted": True, "marketingOptIn": False,
    })


def test_unknown_username_login_is_logged(client, db):
    client.post("/login", json={"identifier": "nobody-at-all", "password": "whatever-i-typed"})

    rows = db.query(database.AuditLog).filter(database.AuditLog.action == "login_failed_unknown_user").all()
    assert len(rows) == 1
    assert rows[0].target == "nobody-at-all"
    assert rows[0].ip_address  # something was captured, even if "testclient"/"unknown"

    # The password the attacker typed must never appear anywhere in the row.
    row_text = f"{rows[0].action} {rows[0].target} {rows[0].old_value} {rows[0].new_value}"
    assert "whatever-i-typed" not in row_text


def test_wrong_password_login_is_logged_with_ip_and_no_password(client, db):
    _register(client, "auditwrongpw")
    client.post("/login", json={"identifier": "auditwrongpw", "password": "definitely-wrong-password"})

    rows = db.query(database.AuditLog).filter(database.AuditLog.action == "login_failed_wrong_password").all()
    assert len(rows) == 1
    assert rows[0].target == "auditwrongpw"
    assert rows[0].ip_address

    row_text = f"{rows[0].action} {rows[0].target} {rows[0].old_value} {rows[0].new_value}"
    assert "definitely-wrong-password" not in row_text


def test_account_lockout_from_login_is_logged(client, db):
    _register(client, "auditlockout")
    for _ in range(5):
        client.post("/login", json={"identifier": "auditlockout", "password": "wrong"})

    rows = db.query(database.AuditLog).filter(database.AuditLog.action == "login_failed_account_locked").all()
    assert len(rows) == 1
    assert rows[0].target == "auditlockout"


def _make_admin_and_get_code(client, db, username="auditadmin"):
    _register(client, username)
    user = db.query(database.UserModel).filter(database.UserModel.username == username).first()
    user.isAdmin = True
    db.commit()
    client.post("/login", json={"identifier": username, "password": "longenoughpassword"})
    record = (
        db.query(database.TwoFactorCodeModel)
        .filter(database.TwoFactorCodeModel.username == username, database.TwoFactorCodeModel.used == False)
        .order_by(database.TwoFactorCodeModel.id.desc())
        .first()
    )
    return record.code


def test_successful_admin_2fa_is_logged(client, db):
    username = "auditadminsuccess"
    code = _make_admin_and_get_code(client, db, username)

    resp = client.post("/admin/verify-2fa", json={"username": username, "code": code})
    assert resp.json().get("token")

    rows = db.query(database.AuditLog).filter(database.AuditLog.action == "admin_2fa_success").all()
    assert len(rows) == 1
    assert rows[0].target == username
    assert rows[0].ip_address


def test_failed_admin_2fa_is_logged_without_the_code(client, db):
    username = "auditadminfail"
    real_code = _make_admin_and_get_code(client, db, username)
    wrong_code = "000000" if real_code != "000000" else "111111"

    client.post("/admin/verify-2fa", json={"username": username, "code": wrong_code})

    rows = db.query(database.AuditLog).filter(database.AuditLog.action == "admin_2fa_failed").all()
    assert len(rows) == 1
    assert rows[0].target == username
    assert rows[0].ip_address

    # The guessed code AND the real code must never appear in the logged row.
    row_text = f"{rows[0].action} {rows[0].target} {rows[0].old_value} {rows[0].new_value}"
    assert wrong_code not in row_text
    assert real_code not in row_text


def test_2fa_lockout_is_logged(client, db):
    username = "auditadminlockout"
    real_code = _make_admin_and_get_code(client, db, username)
    wrong_code = "000000" if real_code != "000000" else "111111"

    for _ in range(5):
        client.post("/admin/verify-2fa", json={"username": username, "code": wrong_code})

    rows = db.query(database.AuditLog).filter(database.AuditLog.action == "admin_2fa_locked").all()
    assert len(rows) == 1
    assert rows[0].target == username
