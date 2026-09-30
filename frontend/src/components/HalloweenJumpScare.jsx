// HalloweenJumpScare — first-visit-per-day overlay while Halloween Mode is
// active. Modeled directly on AllergenWarning's "first-visit" modal pattern
// (localStorage-gated, Escape/backdrop-click to dismiss), reusing the same
// .modal-overlay/.modal-backdrop classes.
//
// Gate key is scoped to today's date, so it naturally satisfies both "resets
// daily" and "won't retrigger on every page load or cart action" with one
// mechanism: set once per calendar day, checked once per mount.
//
// Visual-only — no audio. The flash phase is capped under 1s, then settles
// into the discount code card, which stays until dismissed or auto-fades.

import { useState, useEffect } from "react";

const AUTO_FADE_MS = 6000;
const SCARE_PHASE_MS = 700; // under 1s, per spec

function todayKey() {
  const d = new Date();
  return `halloween-jumpscare-${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function HalloweenJumpScare() {
  // Decided once, at component creation, from whether today's key is already
  // set — stable across React StrictMode's dev-only double-invoke of effects
  // (mount -> cleanup -> mount), unlike checking localStorage inside the
  // effect itself, which would see the flag from the first (thrown-away)
  // invoke and skip starting timers on the second (real) one.
  const [shouldShow] = useState(() => !localStorage.getItem(todayKey()));
  const [visible, setVisible] = useState(shouldShow);
  const [phase, setPhase]     = useState("scare"); // "scare" -> "reveal"
  const [copied, setCopied]   = useState(false);

  useEffect(() => {
    if (!shouldShow) return;
    // Idempotent — safe to run twice under StrictMode's double-invoke.
    localStorage.setItem(todayKey(), "true");

    const toReveal = setTimeout(() => setPhase("reveal"), SCARE_PHASE_MS);
    const toFade   = setTimeout(() => setVisible(false), SCARE_PHASE_MS + AUTO_FADE_MS);
    return () => { clearTimeout(toReveal); clearTimeout(toFade); };
  }, [shouldShow]);

  useEffect(() => {
    if (!visible) return;
    function handleEsc(e) { if (e.key === "Escape") setVisible(false); }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [visible]);

  function copyCode() {
    navigator.clipboard.writeText("SPOOKY10").then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  }

  if (!visible) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="jumpscare-title">
      <div className="modal-backdrop" onClick={() => setVisible(false)} />

      {phase === "scare" ? (
        <div className="jumpscare-flash" aria-hidden="true">🎃</div>
      ) : (
        <div className="jumpscare-card page-transition">
          <h2 id="jumpscare-title" className="jumpscare-heading">BOO! 👻</h2>
          <p className="jumpscare-body">Here's 10% off, just for stopping by:</p>
          <div className="jumpscare-code-row">
            <span className="jumpscare-code">SPOOKY10</span>
            <button className="jumpscare-copy-btn" onClick={copyCode}>
              {copied ? "Copied!" : "Copy Code"}
            </button>
          </div>
          <button className="jumpscare-dismiss-btn" onClick={() => setVisible(false)}>
            Continue to the site
          </button>
        </div>
      )}
    </div>
  );
}

export default HalloweenJumpScare;
