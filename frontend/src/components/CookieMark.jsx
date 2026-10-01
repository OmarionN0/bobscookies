// CookieMark — small abstract branded cookie glyph. Pure inline SVG, no
// external asset needed; uses currentColor so it inherits var(--gold).
//
// UNUSED as of the real-photo brand cookie (public/images/brand/
// bobs-cookie.png) replacing it in Navbar/HamburgerMenu/Footer — kept
// rather than deleted in case a future abstract/colorizable mark is
// needed again (e.g. a monochrome favicon or loading state) where a real
// photo wouldn't work. Safe to delete if it's still unused later.

function CookieMark({ size = 22, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`cookie-mark ${className}`}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.9" />
      <circle cx="8.5"  cy="9.5"  r="1.3" fill="var(--bg)" opacity="0.65" />
      <circle cx="14.5" cy="8"    r="1.1" fill="var(--bg)" opacity="0.65" />
      <circle cx="15.5" cy="13.5" r="1.3" fill="var(--bg)" opacity="0.65" />
      <circle cx="10"   cy="15"   r="1"   fill="var(--bg)" opacity="0.65" />
    </svg>
  );
}

export default CookieMark;
