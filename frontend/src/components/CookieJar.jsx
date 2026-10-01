// CookieJar — animated SVG cookie jar that visualizes progress toward the
// customer's NEXT reward tier (not total lifetime points — this is purely a
// visualization layer; Rewards.jsx computes the actual progress numbers from
// real reward-tier data, and passes the same numbers here, to the progress
// bar, and to the on-page text, so the three can never disagree).
//
// Plays a one-time entrance sequence on mount: lid lifts, cookies drop in
// with a staggered little bounce, lid closes. Skips straight to the final
// resting state under prefers-reduced-motion. Pure CSS keyframe animation
// (see style.css) — no animation-driven re-renders.

import { useState } from "react";

// Jar cookies use the same real brand-cookie photo as the navbar/footer
// (public/images/brand/bobs-cookie.png) — NOT the dedicated cursor asset,
// which was shrunk down to ~20px specifically for cursor use and would
// look soft/pixelated scaled back up to the jar's ~30px cookie slots.
// Already cached from the navbar, so this costs no extra network request.
const COOKIE_PHOTO = "/images/brand/bobs-cookie.png";

// Two nested <g>s on purpose: the outer one carries the static SVG
// `transform` ATTRIBUTE that places this cookie in its slot (position/size/
// rotation); the inner one carries the CSS animation class. A CSS
// `transform` on the same element as the positioning attribute would
// replace it outright (CSS transform wins over the attribute), so the
// drop/bounce motion has to live one level in, where it composes with the
// outer placement instead of overwriting it.
function Cookie({ cx, cy, r, rotation = 0, delay = 0 }) {
  const scale = r / 16;
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) rotate(${rotation})`}>
      <g className="jar-cookie-drop" style={{ animationDelay: `${delay}s` }}>
        <image
          href={COOKIE_PHOTO}
          x="-16" y="-16" width="32" height="32"
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
    </g>
  );
}

// A few broken crumb pieces for the zero-point state — small irregular
// fragments of the same cookie, not circles or emoji.
function Crumb({ cx, cy, scale = 1, rotation = 0 }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale}) rotate(${rotation})`}>
      <path d="M -4 -2 L -1 -4 L 3 -3 L 4 1 L 1 3 L -3 2 Z" fill="#8a5a1f" />
      <circle cx="0" cy="-0.5" r="0.7" fill="#2b1810" opacity="0.85" />
    </g>
  );
}

// 8 slots: 6 inside the jar body, 2 "overflow" above the rim for the VIP/full state.
const POSITIONS = [
  { cx: 100, cy: 188, r: 16 },
  { cx: 75,  cy: 182, r: 14 },
  { cx: 125, cy: 182, r: 14 },
  { cx: 100, cy: 158, r: 16 },
  { cx: 76,  cy: 153, r: 13 },
  { cx: 124, cy: 153, r: 13 },
];
const OVERFLOW_POSITIONS = [
  { cx: 90,  cy: 62, r: 12 },
  { cx: 112, cy: 56, r: 11 },
];
const CRUMB_POSITIONS = [
  { cx: 88,  cy: 210, scale: 1,    rotation: 10 },
  { cx: 106, cy: 214, scale: 0.8,  rotation: -20 },
  { cx: 96,  cy: 205, scale: 0.6,  rotation: 55 },
  { cx: 114, cy: 208, scale: 0.7,  rotation: -50 },
];

// progress: 0..1 toward the next tier. isZero/isMaxTier are separate flags
// so "0 points" and "VIP maxed out" each get their own distinct treatment
// even though both are edge cases of `progress`.
function CookieJar({ progress = 0, isZero = false, isMaxTier = false, replayKey = 0 }) {
  const level = Math.min(Math.max(progress, 0), 1);

  const visibleCount = isZero ? 0
    : level < 0.25 ? 1
    : level < 0.50 ? 2
    : level < 0.75 ? 4
    : level < 1.0  ? 5
    : 6;

  const showOverflow = isMaxTier && level >= 1;

  return (
    <svg
      viewBox="0 0 200 250"
      xmlns="http://www.w3.org/2000/svg"
      key={replayKey}
      className={`cookie-jar-svg ${level >= 1 && !isMaxTier ? "cookie-jar-glow" : ""} ${isMaxTier ? "cookie-jar-vip" : ""} ${isZero ? "cookie-jar-shake" : ""}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id="jar-interior">
          <path d="M46 80 Q34 130 38 185 Q42 222 100 222 Q158 222 162 185 Q166 130 154 80 Z" />
        </clipPath>
      </defs>

      <ellipse cx="100" cy="78" rx="58" ry="8" fill="rgba(0,0,0,0.25)" />

      {/* Jar body */}
      <path
        d="M44 78 Q32 130 36 186 Q40 224 100 224 Q160 224 164 186 Q168 130 156 78 Z"
        fill="var(--surface)"
        stroke="rgba(201,150,58,0.35)"
        strokeWidth="1.5"
      />

      <rect
        x="36" y={224 - level * 146} width="128" height={level * 146}
        fill="rgba(201,150,58,0.06)"
        clipPath="url(#jar-interior)"
      />

      <g clipPath="url(#jar-interior)">
        {!isZero && POSITIONS.slice(0, visibleCount).map((pos, i) => (
          <Cookie key={i} {...pos} rotation={(i % 2 ? 12 : -10)} delay={0.55 + i * 0.13} />
        ))}
        {isZero && CRUMB_POSITIONS.map((c, i) => <Crumb key={i} {...c} />)}
      </g>

      {showOverflow && OVERFLOW_POSITIONS.map((pos, i) => (
        <Cookie key={i} {...pos} rotation={i ? -8 : 14} delay={0.9 + i * 0.13} />
      ))}

      {isMaxTier && (
        <g className="jar-vip-star" transform="translate(100 40)" aria-hidden="true">
          <path d="M0 -10 L2.9 -3.1 10 -2.3 4.5 2.5 6 9.8 0 5.9 -6 9.8 -4.5 2.5 -10 -2.3 -2.9 -3.1 Z" fill="var(--gold-light)" />
        </g>
      )}

      {/* Glass shine */}
      <path d="M52 85 Q46 140 48 190" stroke="rgba(255,255,255,0.12)" strokeWidth="6" fill="none" strokeLinecap="round" />

      {/* Lid — animates open/closed once on mount */}
      <g className="jar-lid">
        <rect x="36" y="66" width="128" height="18" rx="5" fill="var(--gold)" />
        <ellipse cx="100" cy="66" rx="64" ry="10" fill="var(--gold-light)" />
        <rect x="86" y="50" width="28" height="18" rx="6" fill="var(--gold)" />
        <ellipse cx="100" cy="50" rx="14" ry="6" fill="var(--gold-light)" />
      </g>
    </svg>
  );
}

// Wrapper that exposes the optional click-to-replay behavior without adding
// complexity to the jar itself — bumping `replayKey` remounts the <svg>,
// which restarts every CSS entrance animation inside it exactly once.
function CookieJarInteractive(props) {
  const [replayKey, setReplayKey] = useState(0);
  const label = props.isZero
    ? "Cookie jar, empty — click to replay"
    : `Cookie jar, ${Math.round(Math.min(Math.max(props.progress, 0), 1) * 100)}% full — click to replay`;
  return (
    <button
      type="button"
      className="rewards-jar-replay-btn"
      onClick={() => setReplayKey(k => k + 1)}
      aria-label={label}
    >
      <CookieJar {...props} replayKey={replayKey} />
    </button>
  );
}

export default CookieJarInteractive;
