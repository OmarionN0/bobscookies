// FloatingCookies — renders 5 real-cookie-photo elements that drift slowly
// upward in the background. They are intentionally invisible at a glance:
// very low opacity, small size, heavy desaturation, and long animation
// durations so they feel like ambient texture rather than a distraction —
// same treatment that made the previous emoji version work, now using the
// real brand cookie photo instead.
//
// Position/timing data lives in floatingCookiesConfig.js, shared with the
// winged Halloween Mode variant (FloatingCookiesHalloween.jsx) so both use
// identical motion — only the per-cookie visual differs between the two.

import { FLOATING_COOKIES } from "./floatingCookiesConfig";

function FloatingCookies() {
  return (
    // Wrapper is fixed so it stays behind all content and never scrolls
    <div className="floating-cookies-wrapper" aria-hidden="true">
      {FLOATING_COOKIES.map((c, i) => (
        <img
          key={i}
          src="/images/brand/bobs-cookie.png"
          alt=""
          className="floating-cookie"
          style={{
            left:              c.left,
            width:             c.size,
            height:            c.size,
            animationDelay:    c.delay,
            animationDuration: c.duration,
          }}
        />
      ))}
    </div>
  );
}

export default FloatingCookies;
