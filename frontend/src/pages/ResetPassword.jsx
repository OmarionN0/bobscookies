// ResetPassword.jsx — allows a user to set a new password via a reset link.
// The reset token is read from the ?token= URL query parameter.
// Reuses the password strength bar from Register.jsx.

import { useState, useEffect } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function ResetPassword({ showToast }) {

  // ── Page title ─────────────────────────────────────────────────────────────
  useEffect(() => {
    document.title = "Bob's Cookies | Reset Password";
  }, []);

  // Read ?token= from the URL (e.g. /reset-password?token=abc123)
  const [searchParams]  = useSearchParams();
  const resetToken       = searchParams.get("token");
  const navigate         = useNavigate();

  const [password, setPassword]       = useState("");
  const [confirm, setConfirm]         = useState("");
  const [strength, setStrength]       = useState(0);
  const [error, setError]             = useState("");
  const [loading, setLoading]         = useState(false);


  // ── Password strength checker (mirrors Register.jsx) ──────────────────────
  function checkStrength(pwd) {
    let score = 0;
    if (pwd.length >= 8)        score++;
    if (/[A-Z]/.test(pwd))      score++;
    if (/[0-9]/.test(pwd))      score++;
    if (/[!@#$%^&*]/.test(pwd)) score++;
    setStrength(score);
  }

  // Show an error if no token is present in the URL
  if (!resetToken) {
    return (
      <main>
        <h1>Reset Password</h1>
        <div className="order-form" style={{ maxWidth: "480px", margin: "0 auto", textAlign: "center" }}>
          <p style={{ color: "var(--muted)", marginBottom: "20px" }}>
            This reset link is invalid or missing. Please request a new one.
          </p>
          <Link to="/forgot-password">
            <button style={{ width: "100%" }}>Request a New Reset Link</button>
          </Link>
        </div>
      </main>
    );
  }


  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Client-side validation
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setError("Password must contain at least one uppercase letter.");
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError("Password must contain at least one number.");
      return;
    }
    if (!/[!@#$%^&*]/.test(password)) {
      setError("Password must contain at least one symbol (!@#$%^&*).");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    fetch(`${API}/reset-password`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ token: resetToken, new_password: password }),
    })
      .then(r => r.json())
      .then(data => {
        setLoading(false);
        if (data.error) {
          setError(data.error);
        } else {
          // Success — toast and redirect to login
          if (showToast) showToast("Password reset! Please log in.");
          navigate("/login");
        }
      })
      .catch(() => {
        setLoading(false);
        setError("Something went wrong. Please try again.");
      });
  }


  return (
    <main>
      <h1>Reset Password</h1>

      <form
        className="order-form"
        style={{ maxWidth: "480px", margin: "0 auto" }}
        onSubmit={handleSubmit}
      >
        <p style={{ color: "var(--muted)", marginBottom: "24px", textAlign: "center" }}>
          Enter your new password below.
        </p>

        {/* New password */}
        <div className="field-wrapper" style={{ marginBottom: "4px" }}>
          <label htmlFor="new-password">New Password</label>
          <input
            id="new-password"
            type="password"
            placeholder="Create a new password"
            value={password}
            onChange={e => { setPassword(e.target.value); checkStrength(e.target.value); }}
            required
          />
        </div>

        {/* Strength bar — reuses the same classes as Register.jsx */}
        <div className="strength-bar" style={{ marginBottom: "20px" }}>
          <div
            className="strength-fill"
            style={{
              width:      `${(strength / 4) * 100}%`,
              background: strength <= 1 ? "red" : strength === 2 ? "orange" : strength === 3 ? "yellow" : "green",
            }}
          />
          <p style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            {strength === 0 ? "" : strength === 1 ? "Weak" : strength === 2 ? "Fair" : strength === 3 ? "Good" : "Strong"}
          </p>
        </div>

        {/* Confirm password */}
        <div className="field-wrapper" style={{ marginBottom: "20px" }}>
          <label htmlFor="confirm-password">Confirm Password</label>
          <input
            id="confirm-password"
            type="password"
            placeholder="Repeat your new password"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            required
          />
        </div>

        {/* Validation error */}
        {error && (
          <p style={{ color: "red", fontSize: "0.9rem", marginBottom: "16px" }}>{error}</p>
        )}

        <button type="submit" style={{ width: "100%" }} disabled={loading}>
          {loading ? "Resetting..." : "Reset Password"}
        </button>

        <p style={{ textAlign: "center", marginTop: "20px", fontSize: "0.9rem" }}>
          <Link to="/login" style={{ color: "var(--gold)" }}>Back to Login</Link>
        </p>
      </form>
    </main>
  );
}

export default ResetPassword;
