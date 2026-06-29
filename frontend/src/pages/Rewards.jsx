import { useState, useEffect } from "react";
import CookieJar from "../components/CookieJar";
import Skeleton from "../components/Skeleton";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// ── AnimatedNumber — counts up from 0 to the target value when mounted ────────
function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    // Respect prefers-reduced-motion
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }

    let start = 0;
    const duration  = 1000;  // ms
    const increment = value / (duration / 16);  // target per 16ms frame
    const timer = setInterval(() => {
      start += increment;
      if (start >= value) {
        setDisplay(value);
        clearInterval(timer);
      } else {
        setDisplay(Math.floor(start));
      }
    }, 16);

    return () => clearInterval(timer);
  }, [value]);

  return <span>{display}</span>;
}

function Rewards({ token }) {
  const [points, setPoints]   = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => { document.title = "Bob's Cookies | Rewards"; }, []);

  useEffect(() => {
    fetch(`${API}/me?token=${token}`)
      .then(res => res.json())
      .then(data => { setPoints(data.points || 0); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  // Jar progress text
  function jarText() {
    if (points <= 0)    return "Start ordering to fill your jar!";
    if (points >= 500)  return "Your jar is full! Claim your reward!";
    if (points >= 375)  return "Almost there! Just a few more cookies.";
    if (points >= 250)  return "Halfway there! Keep going.";
    if (points >= 125)  return "Your jar is filling up!";
    return `${500 - points} more points until your first reward!`;
  }

  const tiers = [
    { threshold: 500,  label: "500 points", reward: "a free cookie" },
    { threshold: 1000, label: "1000 points", reward: "$5 off your next order" },
    { threshold: 2000, label: "2000 points", reward: "a free dozen" },
  ];

  return (
    <main className="order-wrapper page-transition">
      <h1>Rewards</h1>

      {loading ? (
        /* ── Skeleton for points card ── */
        <div className="order-form">
          <Skeleton height="180px" style={{ marginBottom: "20px" }} />
          <Skeleton height="24px" width="50%" style={{ margin: "0 auto 16px" }} rounded />
          {[...Array(3)].map((_, i) => <Skeleton key={i} height="20px" style={{ marginBottom: "12px" }} />)}
        </div>
      ) : (
        <div className="order-form">

          {/* ── Cookie Jar visualization ── */}
          <div className="rewards-jar-section">
            <div className="rewards-jar-wrapper">
              <CookieJar points={points} />
            </div>
            <p className="rewards-jar-text">{jarText()}</p>
          </div>

          {/* ── Points balance with animated counter ── */}
          <h2 style={{ color: "var(--gold)", textAlign: "center", margin: "20px 0 8px" }}>
            🍪 Your Points: <AnimatedNumber value={points} />
          </h2>

          {/* ── Reward tiers ── */}
          <div className="field-wrapper">
            {tiers.map((tier, i) => {
              const unlocked = points >= tier.threshold;
              return (
                <p key={i} style={{ color: unlocked ? "#22c55e" : "var(--muted)", marginBottom: "8px" }}>
                  {unlocked ? "✅" : "🔒"} {tier.label} — {tier.reward}
                </p>
              );
            })}
          </div>

          {/* ── Progress bar ── */}
          <div className="field-wrapper">
            <p style={{ color: "var(--muted)", fontSize: "0.88rem", marginBottom: "8px" }}>
              Progress to next reward:
            </p>
            <div className="strength-bar">
              <div className="strength-fill" style={{
                width: `${Math.min((points / 500) * 100, 100)}%`,
                background: "var(--gold)",
              }} />
            </div>
            <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "6px" }}>
              {Math.max(0, 500 - points)} points until your first reward!
            </p>
          </div>

        </div>
      )}
    </main>
  );
}

export default Rewards;
