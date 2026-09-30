import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Filter } from "bad-words";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const COMMON_PASSWORDS = ["password", "12345678", "password1", "qwerty123", "abc12345", "letmein1"];

function Register({ setToken, setUsername, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Sign Up"; }, []);

  const [email, setEmail]                     = useState("");
  const [formUsername, setFormUsername]       = useState("");
  const [password, setPassword]               = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phonenumber, setPhonenumber]         = useState(0);
  const [confirmation, setConfirmation]       = useState("");
  const [error, setError]                     = useState("");
  const [strength, setStrength]               = useState(0);

  // Birthday Club — month (1 to 12) and day (1 to 31), no year needed
  const [birthdayMonth, setBirthdayMonth] = useState("");
  const [birthdayDay, setBirthdayDay]     = useState("");

  // ── Terms and marketing checkboxes ────────────────────────────────────────
  const [termsAccepted, setTermsAccepted]   = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const navigate = useNavigate();
  const filter   = new Filter();

  // this is the strength bar function
  function strengthChecker(pwd) {
    let score = 0;
    if (pwd.length >= 8)        score++;
    if (/[A-Z]/.test(pwd))      score++;
    if (/[0-9]/.test(pwd))      score++;
    if (/[!@#$%^&*]/.test(pwd)) score++;
    setStrength(score);
  }

  function handleSubmit(e) {
    e.preventDefault(); // stops page from reloading

    // validate
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (!/[A-Z]/.test(password)) {
      setError("Password must contain an uppercase letter");
      return;
    }
    if (!/[0-9]/.test(password)) {
      setError("Password must have a number");
      return;
    }
    if (!/[!@#$%*]/.test(password)) {
      setError("Password must contain a symbol");
      return;
    }

    // Password cannot contain the username (case-insensitive)
    if (formUsername && password.toLowerCase().includes(formUsername.toLowerCase())) {
      setError("Password cannot contain your username");
      return;
    }

    // Reject common passwords
    if (COMMON_PASSWORDS.includes(password.toLowerCase())) {
      setError("That password is too common. Please choose a stronger one.");
      return;
    }

    // ── Confirm password check ──────────────────────────────────────────────
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (formUsername.length < 5) {
      setError("Username must be at least 5 characters");
      return;
    }

    if (filter.isProfane(formUsername)) {
      setError("Username is inappropriate.");
      return;
    }

    if (!email.includes("@") || !email.includes(".")) {
      setError("Please enter a valid email");
      return;
    }

    // remove any non-digit characters first, then check length
    const cleanPhone = phonenumber.toString().replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      setError("Phone number must be 10 digits");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError("Please enter a valid email address");
      return;
    }

    // ── Terms acceptance required ──────────────────────────────────────────────
    if (!termsAccepted) {
      setError("Please accept the Terms of Service to continue");
      return;
    }

    // Build the "MM-DD" birthday string only if both fields are filled in
    let birthday = null;
    if (birthdayMonth && birthdayDay) {
      birthday = `${String(birthdayMonth).padStart(2, "0")}-${String(birthdayDay).padStart(2, "0")}`;
    }

    // collects the registration data
    const registerData = {
      username: formUsername,
      email,
      password,
      phonenumber,
      birthday,  // null if the user skipped the birthday fields
      termsAccepted,
      marketingOptIn,
    };
    console.log(registerData); // test it first

    fetch(`${API}/register`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(registerData),
    })
      .then(res => res.json())
      .then(data => {
        setConfirmation(data.message);
        if (data.token) {
          setToken(data.token);
          setUsername(data.username);
          // Clear confirm field on successful registration
          setConfirmPassword("");
          showToast(`Welcome to Bob's Cookies ${data.username}! 🍪`);
          navigate("/");
        }
        if (data.error) {
          setError(data.error);
        }
      });
  }

  return (
    <main className="auth-page auth-page-wide">
      <h1 className="auth-heading">Sign Up</h1>
      <form className="auth-form" onSubmit={handleSubmit}>

        <div className="form-grid">

          {/* 1 - Username */}
          <div className="field-wrapper">
            <label htmlFor="username">Username</label>
            {/* e = the event / e.target = the input element / e.target.value = what was typed */}
            <input
              id="username"
              type="text"
              placeholder="Create a username"
              value={formUsername}
              onChange={e => setFormUsername(e.target.value)}
            />
          </div>

          {/* Email */}
          <div className="field-wrapper">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              placeholder="Create an email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
          </div>

          {/* Password + strength bar */}
          <div className="field-wrapper">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Create a password"
              value={password}
              onChange={e => { setPassword(e.target.value); strengthChecker(e.target.value); }}
            />

            <div className="strength-bar">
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
          </div>

          {/* ── Confirm Password ── */}
          <div className="field-wrapper">
            <label htmlFor="confirmPassword">Confirm Password</label>
            <input
              id="confirmPassword"
              type="password"
              placeholder="Re-enter your password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
            />
            {confirmPassword.length > 0 && (
              <p style={{
                fontSize: "0.8rem", marginTop: "4px",
                color: password === confirmPassword ? "#22c55e" : "#e07060"
              }}>
                {password === confirmPassword ? "Passwords match ✓" : "Passwords do not match"}
              </p>
            )}
          </div>

          <div className="field-wrapper">
            <label htmlFor="phonenumber">Phone number</label>
            <input
              id="phonenumber"
              type="number"
              placeholder="Enter your phone number"
              value={phonenumber}
              onChange={e => setPhonenumber(e.target.value)}
            />
          </div>

          {/* ── Birthday Club (optional) ────────────────────────────────────
              We only need month and day so we can send you a birthday discount.
              No year required! Both fields left empty means no birthday on file.
          ──────────────────────────────────────────────────────────────────── */}
          <div className="field-wrapper">
            <label htmlFor="bMonth">Birthday Month (optional)</label>
            <input
              id="bMonth"
              type="number"
              placeholder="Month (1 to 12)"
              min="1"
              max="12"
              value={birthdayMonth}
              onChange={e => setBirthdayMonth(e.target.value)}
            />
          </div>

          <div className="field-wrapper">
            <label htmlFor="bDay">Birthday Day (optional)</label>
            <input
              id="bDay"
              type="number"
              placeholder="Day (1 to 31)"
              min="1"
              max="31"
              value={birthdayDay}
              onChange={e => setBirthdayDay(e.target.value)}
            />
          </div>

        </div>

        {/* ── Terms and Marketing checkboxes ────────────────────────────────────
            Terms acceptance is required. Marketing opt-in is optional.
            Both links open in a new tab so the user doesn't lose their form.
        ─────────────────────────────────────────────────────────────────────── */}
        <div className="register-checkboxes">

          {/* Required: Terms of Service + Privacy Policy */}
          <label className={`register-checkbox-label ${!termsAccepted && error.includes("Terms") ? "checkbox-error" : ""}`}>
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={e => { setTermsAccepted(e.target.checked); if (e.target.checked) setError(""); }}
            />
            <span>
              I agree to the{" "}
              <a href="/terms" target="_blank" rel="noopener noreferrer" style={{ color: "var(--gold)" }}>
                Terms of Service
              </a>
              {" "}and{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: "var(--gold)" }}>
                Privacy Policy
              </a>
            </span>
          </label>

          {/* Optional: Marketing emails */}
          <label className="register-checkbox-label">
            <input
              type="checkbox"
              checked={marketingOptIn}
              onChange={e => setMarketingOptIn(e.target.checked)}
            />
            <span>
              I would like to receive promotional emails about new flavors and deals
            </span>
          </label>

        </div>

        {/* show error message if there is one */}
        {error && <p className="auth-error">{error}</p>}

        <button type="submit" className="auth-submit-btn">Sign Up</button>

      </form>
      {confirmation && <p className="confirmation">{confirmation}</p>}
    </main>
  );
}

export default Register;
