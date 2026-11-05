# Fix 4: registration had no minimum password length — a 1-character
# password hashed just as "successfully" as a strong one.

def _register(client, password, username="pwlengthuser"):
    return client.post("/register", json={
        "username": username,
        "email": f"{username}@example.com",
        "password": password,
        "phonenumber": "6625550100",
        "birthday": "2000-01-01",
        "termsAccepted": True,
        "marketingOptIn": False,
    })


def test_short_password_is_rejected_with_clear_message(client):
    resp = _register(client, "short1")  # 6 chars
    assert resp.status_code == 200  # matches existing style — business-rule errors are 200+error body, not 400
    body = resp.json()
    assert "error" in body
    assert "8 characters" in body["error"]
    assert "token" not in body


def test_exactly_seven_characters_still_rejected(client):
    resp = _register(client, "1234567")  # 7 chars — one below the line
    assert "error" in resp.json()


def test_exactly_eight_characters_is_accepted(client):
    resp = _register(client, "12345678")  # exactly 8 — the boundary itself must pass
    body = resp.json()
    assert "token" in body, body


def test_long_password_still_works(client):
    resp = _register(client, "a-reasonably-long-passphrase")
    assert resp.json().get("token")
