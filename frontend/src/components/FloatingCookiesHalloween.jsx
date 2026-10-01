// FloatingCookiesHalloween — Halloween Mode variant of FloatingCookies.
// Same wrapper, positioning, and animation as the normal version (shared via
// floatingCookiesConfig.js) — the only difference is each cookie renders with
// small bat wings (inline SVG) on either side. The underlying drift animation
// itself is untouched; this only changes what's drawn per cookie.

import { FLOATING_COOKIES } from "./floatingCookiesConfig";

// A small bat-wing silhouette, sized in em so it scales with each cookie's
// own font-size. Mirrored via CSS transform for the opposite side.
function Wing({ side }) {
  return (
    <svg
      viewBox="0 0 24 20"
      className={`floating-cookie-wing floating-cookie-wing-${side}`}
      aria-hidden="true"
    >
      <path
        d="M24 10 C18 2, 10 0, 0 6 C6 6, 8 9, 4 11 C9 10, 10 13, 6 16 C12 15, 15 16, 24 10 Z"
        fill="currentColor"
      />
    </svg>
  );
}

function FloatingCookiesHalloween() {
  return (
    // Wrapper is fixed so it stays behind all content and never scrolls
    <div className="floating-cookies-wrapper" aria-hidden="true">
      {FLOATING_COOKIES.map((c, i) => (
        <span
          key={i}
          className="floating-cookie-winged"
          style={{
            left:              c.left,
            width:             c.size,
            height:            c.size,
            fontSize:          c.size, // sizes the wings below, which are in em
            animationDelay:    c.delay,
            animationDuration: c.duration,
          }}
        >
          <Wing side="left" />
          <img src="/images/brand/bobs-cookie.png" alt="" className="floating-cookie-img" />
          <Wing side="right" />
        </span>
      ))}
    </div>
  );
}

export default FloatingCookiesHalloween;
