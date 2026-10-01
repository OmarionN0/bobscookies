import { useState, useEffect } from "react";
import CookieJar from "../components/CookieJar";
import Skeleton from "../components/Skeleton";
import Icon from "../components/Icon";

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

  // Re-fetches whenever `token` changes — not just once on mount. This page
  // is already wrapped in <ProtectedRoute>, which unmounts it the moment
  // `token` goes null (logout), so in practice that alone prevents a stale
  // account's points/redemptions from lingering. Keying this effect on
  // `token` too is defense-in-depth: if this component is ever reached
  // without an intervening unmount/remount (e.g. a future routing change),
  // it still re-fetches fresh data for whoever is actually logged in now,
  // instead of trusting that a previous mount's data is still correct.
  useEffect(() => {
    if (!token) {
      setPoints(0);
      setRedemptions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([loadPoints(), loadRedemptions()]).finally(() => setLoading(false));
  }, [token]);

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

  // ── Single source of truth for progress-to-next-tier ────────────────────
  // The jar, the progress bar, and the on-page text all read from this one
  // calculation (see Section AO / "must never disagree") instead of each
  // computing their own version of "how full."
  const nextTier       = TIERS.find(t => points < t.points);
  const prevThreshold  = [...TIERS].reverse().find(t => points >= t.points)?.points || 0;
  const isMaxTier       = !nextTier; // already past the top (VIP) tier
  const progressTarget  = nextTier ? nextTier.points : prevThreshold;
  const progressSpan    = progressTarget - prevThreshold;
  const progress         = isMaxTier ? 1 : Math.min(Math.max(points - prevThreshold, 0) / (progressSpan || 1), 1);
  const progressPct      = Math.round(progress * 100);
  const isZero           = points <= 0;
  const pointsToNext     = nextTier ? nextTier.points - points : 0;

  // Jar/status caption — tracks the same progress value used everywhere else.
  function jarText() {
    if (isZero)                return "Your jar is looking a little empty.";
    if (isMaxTier)              return "You've maxed out the jar — cookie legend status!";
    if (progress >= 1)         return "Your jar is full! Claim your reward below.";
    if (progress >= 0.75)      return "Almost there! Just a few more cookies.";
    if (progress >= 0.5)       return "Halfway there! Keep going.";
    if (progress >= 0.25)      return "Your jar is filling up!";
    return "Start earning points and fill it up.";
  }

  const activeRedemptions  = redemptions.filter(r => !r.used && !r.expired);
  const expiredRedemptions = redemptions.filter(r => !r.used && r.expired);

  function formatExpiry(iso) {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  return (
    <main className="order-wrapper page-transition">
      {/* .order-wrapper lays its direct children out in a row by default
          (see the same note in OrderHistory.jsx) — everything below is
          grouped into one column so the heading sits above the content
          instead of floating disconnected to its left. */}
      <div className="rewards-page">
        <h1>Rewards</h1>

        {loading ? (
          <div className="order-form">
            <Skeleton height="180px" style={{ marginBottom: "20px" }} />
            <Skeleton height="24px" width="50%" style={{ margin: "0 auto 16px" }} rounded />
            {[...Array(3)].map((_, i) => <Skeleton key={i} height="20px" style={{ marginBottom: "12px" }} />)}
          </div>
        ) : (
          <>
            <div className="rewards-layout">

              {/* ── Cookie jar — visualizes progress toward the next tier ── */}
              <div className="rewards-jar-section">
                <div className="rewards-jar-wrapper">
                  <CookieJar progress={progress} isZero={isZero} isMaxTier={isMaxTier} />
                </div>
                <p className="rewards-jar-text">{jarText()}</p>
              </div>

              {/* ── Points, next reward, progress ── */}
              <div className="rewards-info-col">
                <div className="rewards-points-block">
                  <span className="rewards-points-value"><AnimatedNumber value={points} /></span>
                  <span className="rewards-points-label">Points</span>
                </div>

                {nextTier ? (
                  <div className="rewards-next-reward">
                    <span className="rewards-next-label">Next Reward</span>
                    <span className="rewards-next-name">{nextTier.label}</span>
                    <span className="rewards-next-remaining">{pointsToNext} points to go</span>
                  </div>
                ) : (
                  <div className="rewards-next-reward">
                    <span className="rewards-next-label">Status</span>
                    <span className="rewards-next-name">Cookie Legend <Icon name="star-filled" size={16} /></span>
                    <span className="rewards-next-remaining">Every tier unlocked</span>
                  </div>
                )}

                <div
                  className="rewards-progress-track"
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${progressPct}% of the way to ${nextTier ? nextTier.label : "the top tier"}`}
                >
                  <div className="rewards-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
              </div>
            </div>

            {/* ── Reward milestones ── */}
            <div className="rewards-milestones">
              {TIERS.map(tier => {
                const unlocked = points >= tier.points;
                const isCurrentTarget = nextTier?.points === tier.points;
                return (
                  <div
                    key={tier.points}
                    className={`rewards-milestone-row ${unlocked ? "rewards-milestone-done" : ""} ${isCurrentTarget ? "rewards-milestone-current" : ""}`}
                  >
                    <span className="rewards-milestone-icon">
                      <Icon name={unlocked ? "circle-check-filled" : isCurrentTarget ? "target-arrow" : "lock"} size={18} />
                    </span>
                    <span className="rewards-milestone-text">
                      {tier.points} pts — {tier.label}
                      {tier.vip && <span className="rewards-milestone-vip"><Icon name="star-filled" size={13} /> VIP</span>}
                    </span>
                    {unlocked && (
                      <button
                        className="cotm-order-btn rewards-claim-btn"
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

            {/* ── Claimed reward codes ── */}
            {activeRedemptions.length > 0 && (
              <div className="field-wrapper rewards-codes-block">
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
              <div className="field-wrapper rewards-codes-block">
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
          </>
        )}
      </div>
    </main>
  );
}

export default Rewards;
