// CookieMark — small branded cookie glyph used in place of the system 🍪
// emoji anywhere the logo appears (Navbar, HamburgerMenu). Pure inline SVG,
// no external asset needed; uses currentColor so it inherits var(--gold) —
// which already shifts under both light-mode and halloween-mode, so no
// separate theme handling is needed here.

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
