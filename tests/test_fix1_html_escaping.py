# Fix 1: user-supplied text must never reach an HTML email body unescaped.
#
# Covers both spots the task named (catering inquiry, and what turned out to
# be DEAD code in send_order_confirmation_email/send_admin_new_order_email —
# see test_order_confirmation_dead_code_path_is_unreachable below) plus the
# ACTUAL live pay-at-pickup email path inside create_checkout_session, which
# has the same bug and is what real orders go through today.

import datetime

PAYLOAD = '<a href="https://evil.example">click</a>'
ESCAPED = "&lt;a href=&quot;https://evil.example&quot;&gt;click&lt;/a&gt;"


def test_catering_inquiry_email_is_escaped(client, fake_sendgrid):
    resp = client.post("/catering", json={
        "name": PAYLOAD,
        "email": "attacker@example.com",
        "phone": "6625550100",
        "event_type": PAYLOAD,
        "event_date": "2026-12-01",
        "guests": 10,
        "cookies_needed": 24,
        "flavors": PAYLOAD,
        "special_requests": PAYLOAD,
    })
    assert resp.status_code == 200

    assert len(fake_sendgrid.sent) == 1
    sent_html = fake_sendgrid.last_html()

    # The raw payload must never appear verbatim in the rendered email...
    assert PAYLOAD not in sent_html
    # ...and the escaped form must be there instead, proving html.escape()
    # actually ran rather than the field being dropped/blocked.
    assert ESCAPED in sent_html


def _setup_pickup(db):
    """Minimal admin-configured state needed for create_checkout_session's
    pay-at-pickup branch to accept an order: one active location, and a
    pickup date/time slot in the future."""
    import database

    location = database.PickupLocationModel(
        name="Test Pickup Spot", address="123 Test St", notes="",
        is_active=True, time_slots=None,
    )
    db.add(location)
    db.commit()
    db.refresh(location)

    settings = database.get_pickup_settings(db)
    tomorrow = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()
    settings.next_pickup_date = tomorrow
    settings.available_time_slots = [
        {"start": "13:00", "end": "14:00", "label": "1:00 PM - 2:00 PM"}
    ]
    db.commit()
    return location


def _register_and_login(client, username="xsstestuser"):
    client.post("/register", json={
        "username": username,
        "email": f"{username}@example.com",
        "password": "longenoughpassword",
        "phonenumber": "6625550100",
        "birthday": "2000-01-01",
        "termsAccepted": True,
        "marketingOptIn": False,
    })
    resp = client.post("/login", json={"identifier": username, "password": "longenoughpassword"})
    return resp.json()["token"]


def test_live_pay_at_pickup_order_emails_are_escaped(client, db, fake_sendgrid):
    """This is the real, reachable code path every live order goes through —
    not the dead webhook-only functions. Both the customer reservation email
    and the admin new-order email must escape the attacker-controlled fields:
    name, instructions, and the bundle/flavor strings (which aren't validated
    against the real catalog server-side, so are attacker-controllable via a
    raw API request even without using the real checkout UI)."""
    location = _setup_pickup(db)
    token = _register_and_login(client)

    resp = client.post(f"/create-checkout-session?token={token}", json={
        "items": [{"name": "Test Bundle", "description": "4 cookies", "price_cents": 1400, "quantity": 1}],
        "order_items": [{"bundle_name": PAYLOAD, "flavor": PAYLOAD, "cookie_count": 4, "price": 14.0}],
        "description": "Test Bundle",
        "name": PAYLOAD,
        "email": "xsstestuser@example.com",
        "instructions": PAYLOAD,
        "delivery_method": "pickup",
        "delivery_address": "",
        "time_slot_start": "13:00",
        "location_id": location.id,
        "location_date_id": None,
        "total_cookies": 4,
        "is_gift": False,
        "gift_message": "",
        "gift_recipient": "",
        "referral_code": "",
        "reward_code": "",
        "promo_code": "",
        "free_flavors": [],
    })
    assert resp.status_code == 200, resp.text
    assert resp.json()["pay_at_pickup"] is True

    # One email to the customer, one to the shop's inbox.
    assert len(fake_sendgrid.sent) == 2
    for message in fake_sendgrid.sent:
        sent_html = message.get()["content"][0]["value"]
        assert PAYLOAD not in sent_html, "raw <a> tag leaked into an order email unescaped"
        assert ESCAPED in sent_html


def test_order_confirmation_dead_code_path_is_unreachable(client):
    """Documents a real finding from this fix, not just a happy path: the
    /webhook endpoint (which is the only caller of send_order_confirmation_email
    and send_admin_new_order_email — the two functions the task explicitly
    named) hard-returns before reaching them, because Stripe online checkout
    is retired in favor of pay-at-pickup. They were still fixed for
    correctness/if Stripe is ever reactivated, but the LIVE vulnerability was
    actually in create_checkout_session's inline pay-at-pickup email block
    (covered above), which this test confirms by asserting /webhook no-ops."""
    resp = client.post("/webhook", content=b"{}", headers={"stripe-signature": "irrelevant"})
    assert resp.status_code == 200
    assert resp.json() == {"status": "disabled", "reason": "stripe_checkout_retired"}
