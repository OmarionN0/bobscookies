// FloatingCookies — renders 5 cookie emoji elements that drift slowly upward
// in the background. They are intentionally invisible at a glance: very low
// opacity, small size, and long animation durations so they feel like ambient
// texture rather than a distraction.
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
        <span
          key={i}
          className="floating-cookie"
          style={{
            left:             c.left,
            fontSize:         c.size,
            animationDelay:   c.delay,
            animationDuration: c.duration,
          }}
        >
          🍪
        </span>
      ))}
    </div>
  );
}

export default FloatingCookies;
