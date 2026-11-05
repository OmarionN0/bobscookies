# Sanity check for the test harness itself — if this fails, something about
# the fixtures (DB isolation, SendGrid faking, TestClient) is broken, and the
# fix-specific test files below can't be trusted either.

def test_app_boots_and_responds(client):
    resp = client.get("/")
    assert resp.status_code == 200


def test_fake_sendgrid_intercepts_send(fake_sendgrid):
    import sendgrid
    from sendgrid.helpers.mail import Mail

    sg = sendgrid.SendGridAPIClient("not-a-real-key")
    sg.send(Mail(from_email="a@b.com", to_emails="c@d.com",
                  subject="x", html_content="<p>hi</p>"))

    assert len(fake_sendgrid.sent) == 1
    assert fake_sendgrid.last_html() == "<p>hi</p>"


def test_register_and_login_round_trip(client):
    resp = client.post("/register", json={
        "username": "smoketestuser1",
        "email": "smoketest1@example.com",
        "password": "longenoughpassword",
        "phonenumber": "6625550100",
        "birthday": "2000-01-01",
        "termsAccepted": True,
        "marketingOptIn": False,
    })
    assert resp.status_code == 200
    assert "token" in resp.json()

    resp = client.post("/login", json={
        "identifier": "smoketestuser1",
        "password": "longenoughpassword",
    })
    assert resp.status_code == 200
    assert resp.json().get("token")
