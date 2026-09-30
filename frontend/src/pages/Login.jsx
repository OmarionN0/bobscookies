import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Login({ setToken, setUsername, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Log In"; }, []);

  // ── Step 1: credentials ────────────────────────────────────────────────────
  const [identifier, setIdentifier]     = useState("");
  const [password, setPassword]         = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError]               = useState("");
  const [attemptsLeft, setAttemptsLeft] = useState(null);
  const [locked, setLocked]             = useState(false);

  // ── Step 2: 2FA (admin only) ───────────────────────────────────────────────
  // When the server returns { requires_2fa: true } we flip to the 2FA screen.
  const [needs2fa, setNeeds2fa]           = useState(false);
  const [adminUsername, setAdminUsername] = useState("");
  // Six individual digit inputs stored as an array
  const [digits, setDigits]             = useState(["", "", "", "", "", ""]);
  const digitRefs                        = useRef([]);
  const [tfaError, setTfaError]         = useState("");
  const [resendCooldown, setResendCooldown] = useState(0); // seconds remaining
  const cooldownRef                       = useRef(null);

  const navigate = useNavigate();


  // ── Step 1 submit ──────────────────────────────────────────────────────────
  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    fetch(`${API}/login`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ identifier, password }),
    })
      .then(res => res.json())
      .then(data => {
        if (data.requires_2fa) {
          // Admin: flip to the 2FA screen
          setAdminUsername(data.username);
          setNeeds2fa(true);
          startResendCooldown();
          return;
        }
        if (data.token) {
          setToken(data.token);
          setUsername(data.username);
          showToast(`Welcome back ${data.username}! 👋`);
          navigate("/");
          return;
        }
        setError(data.error || "Something went wrong. Please try again.");
        setLocked(data.locked || false);
        setAttemptsLeft(data.attempts_remaining ?? null);
      });
  }


  // ── 2FA helpers ────────────────────────────────────────────────────────────

  function startResendCooldown() {
    setResendCooldown(60);
    clearInterval(cooldownRef.current);
    cooldownRef.current = setInterval(() => {
      setResendCooldown(prev => {
        if (prev <= 1) { clearInterval(cooldownRef.current); return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  // Handle typing in the individual digit boxes
  function handleDigitChange(index, value) {
    // Only allow a single digit character
    const cleaned = value.replace(/\D/g, "").slice(-1);
    const next    = [...digits];
    next[index]   = cleaned;
    setDigits(next);
    setTfaError("");

    // Auto-advance to the next box when a digit is entered
    if (cleaned && index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(index, e) {
    // Backspace on empty box: move focus back to previous box
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    }
  }

  // Paste support: paste 6 digits at once
  function handleDigitPaste(e) {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i];
    setDigits(next);
    digitRefs.current[Math.min(pasted.length, 5)]?.focus();
  }

  // Submit the 2FA code
  function handleVerify() {
    const code = digits.join("");
    if (code.length < 6) { setTfaError("Please enter all 6 digits."); return; }

    fetch(`${API}/admin/verify-2fa`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ username: adminUsername, code }),
    })
      .then(res => res.json())
      .then(data => {
        if (data.token) {
          setToken(data.token);
          setUsername(data.username);
          showToast(`Welcome back ${data.username}! 👋`);
          navigate("/");
        } else {
          setTfaError(data.error || "Verification failed. Please try again.");
          // Clear the inputs so the admin can re-enter
          setDigits(["", "", "", "", "", ""]);
          digitRefs.current[0]?.focus();
        }
      });
  }

  // Allow Enter key to submit the 2FA form
  function handleVerifyKeyDown(e) {
    if (e.key === "Enter") handleVerify();
  }

  // Resend a fresh code by re-triggering the login endpoint
  function handleResend() {
    if (resendCooldown > 0) return;
    fetch(`${API}/login`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ identifier: adminUsername, password }),
    })
      .then(res => res.json())
      .then(data => {
        if (data.requires_2fa) {
          setDigits(["", "", "", "", "", ""]);
          setTfaError("");
          startResendCooldown();
          showToast("A new code has been sent.");
        }
      });
  }

  function backToLogin() {
    setNeeds2fa(false);
    setDigits(["", "", "", "", "", ""]);
    setTfaError("");
    clearInterval(cooldownRef.current);
  }


  // ── 2FA Screen ─────────────────────────────────────────────────────────────
  if (needs2fa) {
    return (
      <main className="auth-page">
        <h1 className="auth-heading">Verify Your Identity</h1>

        <div className="auth-form" style={{ maxWidth: "480px", margin: "0 auto" }}>
          <p style={{ color: "var(--muted)", textAlign: "center", marginBottom: "8px" }}>
            We sent a verification code to your admin email.
            Please enter it below.
          </p>
          <p style={{ color: "var(--muted)", fontSize: "0.82rem", textAlign: "center", marginBottom: "4px" }}>
            Code expires in 10 minutes.
          </p>

          {/* ── Six individual digit boxes ── */}
          <div className="tfa-code-wrapper" onKeyDown={handleVerifyKeyDown}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={el => digitRefs.current[i] = el}
                className="tfa-digit"
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={d}
                onChange={e => handleDigitChange(i, e.target.value)}
                onKeyDown={e => handleDigitKeyDown(i, e)}
                onPaste={i === 0 ? handleDigitPaste : undefined}
                autoFocus={i === 0}
              />
            ))}
          </div>

          {tfaError && (
            <p style={{ color: "red", textAlign: "center", fontSize: "0.9rem", marginBottom: "12px" }}>
              {tfaError}
            </p>
          )}

          <button
            onClick={handleVerify}
            className="auth-submit-btn"
            style={{ marginBottom: "12px" }}
          >
            Verify
          </button>

          {/* Resend link with 60-second cooldown */}
          <div className="tfa-resend-row">
            {resendCooldown > 0 ? (
              <span>Resend code in {resendCooldown}s</span>
            ) : (
              <button className="tfa-resend-btn" onClick={handleResend}>
                Resend code
              </button>
            )}
          </div>

          <p style={{ textAlign: "center", marginTop: "16px", fontSize: "0.88rem" }}>
            <button
              onClick={backToLogin}
              style={{
                background: "none", border: "none",
                color: "var(--muted)", cursor: "pointer", fontSize: "0.88rem"
              }}
            >
              Back to login
            </button>
          </p>
        </div>
      </main>
    );
  }


  // ── Step 1: Normal Login Screen ────────────────────────────────────────────
  return (
    <main className="auth-page">
      <h1 className="auth-heading">Login</h1>

      <form className="auth-form" onSubmit={handleSubmit}>

        {/* Username or Email */}
        <div className="auth-field">
          <label htmlFor="identifier">Username or Email</label>
          <input
            id="identifier"
            type="text"
            placeholder="Enter your username or email"
            value={identifier}
            onChange={e => setIdentifier(e.target.value)}
          />
        </div>

        {/* Password */}
        <div className="auth-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
          <Link to="/forgot-password" className="auth-forgot-link">
            Forgot your password?
          </Link>
        </div>

        {/* Error and lockout messages */}
        {error && (
          <div className="auth-error-block">
            <p className="auth-error">{error}</p>
            {attemptsLeft !== null && !locked && (
              <p className="auth-error-note">
                {attemptsLeft} attempts remaining before lockout
              </p>
            )}
          </div>
        )}

        <button type="submit" className="auth-submit-btn">Login</button>
      </form>

      {confirmation && !error && (
        <p className="confirmation">{confirmation}</p>
      )}

      <p className="auth-switch-line">
        Don't have an account?{" "}
        <Link to="/register" className="auth-switch-link">Sign up</Link>
      </p>
    </main>
  );
}

export default Login;
