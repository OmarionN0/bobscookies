# Fix 3: IP-based rate limiting on login, register, admin 2FA, and the
# promo/reward code validation endpoints — plus proving the real client IP
# (not Render's proxy IP) is what's actually used as the limiting key.
#
# get_client_ip()'s own trust logic (which entry in X-Forwarded-For is safe
# to believe) has its own dedicated test file —
# test_fix3b_proxy_ip_spoofing.py — since that's a correctness/security
# property worth testing in isolation from the rate-limit thresholds here.


def test_login_is_rate_limited_after_10_per_minute(client):
    # Same (nonexistent) identifier every time — proves limiting happens
    # at the endpoint/IP level, independent of whether the account exists.
    for _ in range(10):
        resp = client.post("/login", json={"identifier": "nobody", "password": "x"})
        assert resp.status_code == 200  # "User not found" is a 200 with an error body

    resp = client.post("/login", json={"identifier": "nobody", "password": "x"})
    assert resp.status_code == 429


def test_unknown_username_attempts_count_toward_the_limit(client):
    """Explicit requirement from the task: a username that doesn't exist at
    all must still consume rate-limit budget, not just real accounts —
    otherwise username enumeration itself would be unthrottled. Satisfied
    for free here because @limiter.limit wraps the whole endpoint function,
    so it counts every call regardless of what happens inside (including the
    early "User not found" return, which happens before any per-account
    counter in the function body even runs)."""
    for i in range(10):
        resp = client.post("/login", json={"identifier": f"definitely-not-a-real-user-{i}", "password": "x"})
        assert resp.status_code == 200
        assert resp.json() == {"error": "User not found"}

    resp = client.post("/login", json={"identifier": "yet-another-fake-user", "password": "x"})
    assert resp.status_code == 429


def test_register_is_rate_limited_after_5_per_minute(client):
    for i in range(5):
        resp = client.post("/register", json={
            "username": f"ratelimituser{i}", "email": f"rl{i}@example.com",
            "password": "longenoughpassword", "phonenumber": "6625550100",
            "birthday": "2000-01-01", "termsAccepted": True, "marketingOptIn": False,
        })
        assert resp.status_code == 200

    resp = client.post("/register", json={
        "username": "oneTooMany", "email": "onetoomany@example.com",
        "password": "longenoughpassword", "phonenumber": "6625550100",
        "birthday": "2000-01-01", "termsAccepted": True, "marketingOptIn": False,
    })
    assert resp.status_code == 429


def test_admin_verify_2fa_is_rate_limited_after_10_per_minute(client):
    for _ in range(10):
        resp = client.post("/admin/verify-2fa", json={"username": "nobody", "code": "000000"})
        assert resp.status_code == 200

    resp = client.post("/admin/verify-2fa", json={"username": "nobody", "code": "000000"})
    assert resp.status_code == 429


def test_client_ip_prefers_x_forwarded_for_over_proxy_address(client):
    """Proves the real-IP-behind-Render's-proxy requirement: two different
    X-Forwarded-For values must be tracked as two SEPARATE rate-limit
    buckets even though TestClient's actual transport-level address (what
    request.client.host would be, absent X-Forwarded-For) is the same for
    both — i.e. the limiter is really keying on the forwarded header, not
    the proxy's own address."""
    for _ in range(10):
        resp = client.post(
            "/login", json={"identifier": "nobody", "password": "x"},
            headers={"X-Forwarded-For": "203.0.113.10"},
        )
        assert resp.status_code == 200
    # This "visitor" is now at its limit.
    resp = client.post(
        "/login", json={"identifier": "nobody", "password": "x"},
        headers={"X-Forwarded-For": "203.0.113.10"},
    )
    assert resp.status_code == 429

    # A DIFFERENT forwarded IP must have its own, untouched budget.
    resp = client.post(
        "/login", json={"identifier": "nobody", "password": "x"},
        headers={"X-Forwarded-For": "203.0.113.99"},
    )
    assert resp.status_code == 200


