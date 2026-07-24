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

// Redemption ladder — kept in sync with REWARD_TIERS in main.py.
const TIERS = [
  { points: 400,  label: "Free Cookie" },
  { points: 1200, label: "25% off (up to $7)" },
  { points: 2000, label: "Free 4-Pack" },
  { points: 4000, label: "Free 12-Pack", vip: true },
];

const FIRST_TIER = TIERS[0].points;

function Rewards({ token, showToast }) {
  const [points, setPoints]         = useState(0);
  const [loading, setLoading]       = useState(true);
  const [redemptions, setRedemptions] = useState([]);
  const [claiming, setClaiming]     = useState(null);

  useEffect(() => { document.title = "Bob's Cookies | Rewards"; }, []);

  function loadPoints() {
    return fetch(`${API}/me?token=${token}`)
      .then(res => res.json())
      .then(data => setPoints(data.points || 0));
  }

  function loadRedemptions() {
    return fetch(`${API}/rewards/my-redemptions?token=${token}`)
      .then(res => res.json())
      .then(data => setRedemptions(Array.isArray(data) ? data : []));
  }

  useEffect(() => {
    Promise.all([loadPoints(), loadRedemptions()]).finally(() => setLoading(false));
  }, []);

  async function claimTier(tierPoints) {
    setClaiming(tierPoints);
    try {
      const res = await fetch(`${API}/rewards/redeem?token=${token}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ tier_points: tierPoints }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (showToast) showToast(data.detail || "Could not redeem that reward.");
        return;
      }
      if (showToast) showToast(`${data.label} redeemed! Code: ${data.code}`);
      await Promise.all([loadPoints(), loadRedemptions()]);
    } catch {
      if (showToast) showToast("Could not connect to the server. Please try again.");
    } finally {
      setClaiming(null);
    }
  }

  // Jar progress text — tracks progress toward the first reward tier
  function jarText() {
    if (points <= 0)           return "Start ordering to fill your jar!";
    if (points >= FIRST_TIER)  return "Your jar is full! Claim your reward below!";
    if (points >= FIRST_TIER * 0.75) return "Almost there! Just a few more cookies.";
    if (points >= FIRST_TIER * 0.5)  return "Halfway there! Keep going.";
    if (points >= FIRST_TIER * 0.25) return "Your jar is filling up!";
    return `${FIRST_TIER - points} more points until your first reward!`;
  }

  const activeRedemptions  = redemptions.filter(r => !r.used && !r.expired);
  const expiredRedemptions = redemptions.filter(r => !r.used && r.expired);

  function formatExpiry(iso) {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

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
              <CookieJar points={points} max={FIRST_TIER} />
            </div>
            <p className="rewards-jar-text">{jarText()}</p>
          </div>

          {/* ── Points balance with animated counter ── */}
          <h2 style={{ color: "var(--gold)", textAlign: "center", margin: "20px 0 8px" }}>
            🍪 Your Points: <AnimatedNumber value={points} />
          </h2>

          {/* ── Reward tiers ── */}
          <div className="field-wrapper">
            {TIERS.map(tier => {
              const unlocked = points >= tier.points;
              return (
                <div key={tier.points} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  marginBottom: "10px", gap: "12px", flexWrap: "wrap",
                }}>
                  <span style={{ color: unlocked ? "#22c55e" : "var(--muted)" }}>
                    {unlocked ? "✅" : "🔒"} {tier.points} pts — {tier.label}
                    {tier.vip && <span style={{ color: "var(--gold)", marginLeft: "6px" }}>★ VIP</span>}
                  </span>
                  {unlocked && (
                    <button
                      className="cotm-order-btn"
                      style={{ width: "auto", padding: "6px 16px", fontSize: "0.85rem" }}
                      disabled={claiming === tier.points}
                      onClick={() => claimTier(tier.points)}
                    >
                      {claiming === tier.points ? "Claiming..." : "Claim"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── Progress bar ── */}
          {(() => {
            const nextTier = TIERS.find(t => points < t.points);
            const prevThreshold = [...TIERS].reverse().find(t => points >= t.points)?.points || 0;
            const target = nextTier ? nextTier.points : prevThreshold;
            const span = target - prevThreshold;
            const progressPct = nextTier
              ? Math.min(((points - prevThreshold) / span) * 100, 100)
              : 100;
            return (
              <div className="field-wrapper">
                <p style={{ color: "var(--muted)", fontSize: "0.88rem", marginBottom: "8px" }}>
                  Progress to next reward:
                </p>
                <div className="strength-bar">
                  <div className="strength-fill" style={{
                    width: `${progressPct}%`,
                    background: "var(--gold)",
                  }} />
                </div>
                <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "6px" }}>
                  {nextTier
                    ? `${nextTier.points - points} points until ${nextTier.label}!`
                    : "You've unlocked every tier — keep earning for your next VIP reward!"}
                </p>
              </div>
            );
          })()}

          {/* ── Claimed reward codes ── */}
          {activeRedemptions.length > 0 && (
            <div className="field-wrapper">
              <p style={{ color: "var(--muted)", fontSize: "0.88rem", marginBottom: "8px" }}>
                Your reward codes — enter one at checkout:
              </p>
              {activeRedemptions.map(r => (
                <p key={r.code} style={{ color: "var(--gold)", marginBottom: "6px" }}>
                  <strong>{r.code}</strong> — {r.label}
                  <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}> (use by {formatExpiry(r.expires_at)})</span>
                </p>
              ))}
            </div>
          )}

          {/* ── Expired reward codes ── */}
          {expiredRedemptions.length > 0 && (
            <div className="field-wrapper">
              <p style={{ color: "var(--muted)", fontSize: "0.88rem", marginBottom: "8px" }}>
                Expired — these codes are no longer valid:
              </p>
              {expiredRedemptions.map(r => (
                <p key={r.code} style={{ color: "var(--muted)", marginBottom: "6px", textDecoration: "line-through" }}>
                  {r.code} — {r.label}
                </p>
              ))}
            </div>
          )}

        </div>
      )}
    </main>
  );
}

export default Rewards;
