// ForgotPassword.jsx — allows a user to request a password reset email.
// Sends POST /forgot-password with the email address.
// The server NEVER reveals whether the email exists (security best practice).

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function ForgotPassword() {

  // ── Page title ─────────────────────────────────────────────────────────────
  useEffect(() => {
    document.title = "Bob's Cookies | Forgot Password";
  }, []);

  const [email, setEmail]       = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading]   = useState(false);


  function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);

    fetch(`${API}/forgot-password`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ email }),
    })
      .then(r => r.json())
      .then(() => {
        // We always show the same success message regardless of what the server
        // returns — this way the UI never leaks whether the email exists.
        setSubmitted(true);
        setLoading(false);
      })
      .catch(() => {
        setSubmitted(true);
        setLoading(false);
      });
  }


  return (
    <main>
      <h1>Forgot Password</h1>

      <div className="order-form" style={{ maxWidth: "480px", margin: "0 auto" }}>

        {submitted ? (
          /* ── Success state — shown after form submission ── */
          <div style={{ textAlign: "center", padding: "20px 0" }}>
            <p style={{ marginBottom: "16px" }}><Icon name="mail" size={44} style={{ color: "var(--gold)" }} /></p>
            <p style={{ color: "var(--cream)", fontSize: "1.05rem", marginBottom: "8px" }}>
              If that email is registered we sent you a reset link.
            </p>
            <p style={{ color: "var(--muted)", fontSize: "0.95rem", marginBottom: "28px" }}>
              Check your inbox! The link expires in 1 hour.
            </p>
            <Link to="/login">
              <button style={{ width: "100%" }}>Back to Login</button>
            </Link>
          </div>

        ) : (
          /* ── Email input form ── */
          <>
            <p style={{ color: "var(--muted)", marginBottom: "24px", textAlign: "center" }}>
              Enter the email address linked to your account and we will send you a reset link.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="field-wrapper" style={{ marginBottom: "20px" }}>
                <label htmlFor="reset-email">Email Address</label>
                <input
                  id="reset-email"
                  type="email"
                  placeholder="your@email.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>

              <button type="submit" style={{ width: "100%" }} disabled={loading}>
                {loading ? "Sending..." : "Send Reset Link"}
              </button>
            </form>

            <p style={{ textAlign: "center", marginTop: "20px", fontSize: "0.9rem" }}>
              <Link to="/login" style={{ color: "var(--gold)" }}>
                Back to Login
              </Link>
            </p>
          </>
        )}

      </div>
    </main>
  );
}

export default ForgotPassword;
