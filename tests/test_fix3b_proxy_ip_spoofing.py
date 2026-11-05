# Follow-up to Fix 3, found during interview prep: get_client_ip() originally
# trusted the FIRST entry in X-Forwarded-For, which is backwards and
# exploitable. X-Forwarded-For is a chain where each proxy APPENDS its own
# observed IP to the end — the first entry can be whatever the original
# request already had on it, including a value an attacker set themselves.
# Trusting it meant an attacker could send a fresh fake X-Forwarded-For on
# every request and dodge IP-based rate limiting entirely.
#
# Fixed to trust the entry TRUSTED_PROXY_COUNT places from the RIGHT (default
# 1 = Render alone), which is the value Render's own proxy appended from its
# real TCP-level view of the connection — not forgeable by the client.

import main


def test_single_clean_ip_is_used_as_is():
    """The common case: exactly one proxy (Render), exactly one entry."""
    class FakeRequest:
        class client:
            host = "10.0.0.1"  # Render's own address, irrelevant once XFF is present
        headers = {"x-forwarded-for": "198.51.100.7"}

    assert main.get_client_ip(FakeRequest()) == "198.51.100.7"


def test_forged_leading_entry_plus_trusted_trailing_entry():
    """The core spoofing scenario: an attacker sets their own X-Forwarded-For
    on the request; Render's proxy appends the real IP it saw onto the end
    rather than replacing the header. The trusted (rightmost) entry must win,
    not the attacker-controlled (leftmost) one."""
    class FakeRequest:
        class client:
            host = "10.0.0.1"
        headers = {"x-forwarded-for": "1.2.3.4, 198.51.100.50"}  # "1.2.3.4" = attacker's forged value

    assert main.get_client_ip(FakeRequest()) == "198.51.100.50"


def test_many_forged_entries_still_resolves_to_the_trusted_one():
    """An attacker can pad the header with as many fake hops as they want —
    only the single rightmost entry (TRUSTED_PROXY_COUNT=1) is ever trusted,
    regardless of how long the forged prefix is."""
    class FakeRequest:
        class client:
            host = "10.0.0.1"
        headers = {"x-forwarded-for": "9.9.9.1, 9.9.9.2, 9.9.9.3, 9.9.9.4, 198.51.100.99"}

    assert main.get_client_ip(FakeRequest()) == "198.51.100.99"


def test_missing_header_falls_back_to_request_client_host():
    class FakeRequest:
        class client:
            host = "127.0.0.1"
        headers = {}

    assert main.get_client_ip(FakeRequest()) == "127.0.0.1"


def test_malformed_header_falls_back_safely():
    """Empty/whitespace-only segments (stray commas, trailing comma, etc.)
    are dropped rather than treated as real hops, and if nothing usable
    survives, this falls back to request.client.host instead of returning
    an empty string or guessing at a blank entry."""
    class FakeRequestAllBlank:
        class client:
            host = "127.0.0.1"
        headers = {"x-forwarded-for": " , , "}

    assert main.get_client_ip(FakeRequestAllBlank()) == "127.0.0.1"

    class FakeRequestTrailingComma:
        class client:
            host = "10.0.0.1"
        headers = {"x-forwarded-for": "198.51.100.7, "}  # trailing comma, blank last segment

    # The blank trailing segment is dropped, so the real (only) entry is used.
    assert main.get_client_ip(FakeRequestTrailingComma()) == "198.51.100.7"


def test_fewer_entries_than_trusted_proxy_count_falls_back(monkeypatch):
    """If TRUSTED_PROXY_COUNT says "expect 2 trusted hops" but the header
    only has 1 entry, that's fewer verified hops than configured — don't
    guess at a possibly-untrusted entry, fall back to request.client.host."""
    monkeypatch.setattr(main, "TRUSTED_PROXY_COUNT", 2)

    class FakeRequest:
        class client:
            host = "127.0.0.1"
        headers = {"x-forwarded-for": "198.51.100.7"}  # only 1 entry, but 2 expected

    assert main.get_client_ip(FakeRequest()) == "127.0.0.1"


def test_trusted_proxy_count_of_two_takes_second_from_right(monkeypatch):
    """With TRUSTED_PROXY_COUNT=2 (e.g. Cloudflare in front of Render), the
    verified client IP is the entry the OUTERMOST trusted proxy vouched for
    — two places from the right, not the very last entry (which would be
    the innermost proxy's own address, not the visitor's)."""
    monkeypatch.setattr(main, "TRUSTED_PROXY_COUNT", 2)

    class FakeRequest:
        class client:
            host = "10.0.0.5"
        # [forged-or-unknown, cloudflare-verified-client, render-appended]
        headers = {"x-forwarded-for": "9.9.9.9, 198.51.100.42, 10.0.0.1"}

    assert main.get_client_ip(FakeRequest()) == "198.51.100.42"


def test_attacker_cannot_dodge_the_rate_limit_by_rotating_the_header(client):
    """The actual attack this fix closes: send a DIFFERENT forged
    X-Forwarded-For on every request (what an attacker would automate to
    look like a new visitor each time) and confirm the real rate limit still
    trips — because the forged leading entry is ignored and the trusted
    trailing one (constant, since it's TestClient's own fixed transport
    address re-appended by nothing here — see note below) is what's
    actually counted.

    Note: TestClient has no real reverse proxy in front of it, so there's
    nothing to append a second, trusted entry for us. To faithfully simulate
    "attacker-forged leading entry + proxy-verified trailing entry," this
    test fixes the TRUSTED entry to the same real value every time (as a
    genuine proxy would) while rotating a fake one in front of it — proving
    the limiter keys off the stable trusted entry, not the rotating one."""
    for i in range(10):
        resp = client.post(
            "/login", json={"identifier": "nobody", "password": "x"},
            headers={"X-Forwarded-For": f"10.{i}.{i}.{i}, 198.51.100.200"},
        )
        assert resp.status_code == 200

    # 11th request, with YET ANOTHER forged leading value — if the forged
    # entry mattered, this would look like a brand-new visitor and succeed.
    # It must instead be blocked, proving only the trailing trusted entry
    # ("198.51.100.200", unchanged across all 11 requests) was ever counted.
    resp = client.post(
        "/login", json={"identifier": "nobody", "password": "x"},
        headers={"X-Forwarded-For": "255.255.255.255, 198.51.100.200"},
    )
    assert resp.status_code == 429
