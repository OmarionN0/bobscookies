// HamburgerMenu.jsx — mobile-only navigation panel.
// Hidden on desktop via CSS. Shows a hamburger icon button that slides
// open a full-height panel from the right with all nav links inside.

import { useState } from "react";
import { Link } from "react-router-dom";

function HamburgerMenu({ cart, token, username, logout, isBirthday, isAdmin, theme, toggleTheme }) {
  const [isOpen, setIsOpen] = useState(false);

  function open()  { setIsOpen(true);  document.body.style.overflow = "hidden"; }
  function close() { setIsOpen(false); document.body.style.overflow = "";       }

  // Close the panel and also trigger the callback (e.g. logout)
  function closeAndRun(fn) {
    close();
    if (fn) fn();
  }

  return (
    <>
      {/* ── Hamburger icon button ── */}
      <button
        className="hamburger-btn"
        onClick={open}
        aria-label="Open navigation menu"
        aria-expanded={isOpen}
      >
        <span className="ham-bar" />
        <span className="ham-bar" />
        <span className="ham-bar" />
      </button>

      {/* ── Background overlay — click to close ── */}
      {isOpen && (
        <div className="mobile-overlay" onClick={close} aria-hidden="true" />
      )}

      {/* ── Slide-in panel ── */}
      <div className={`mobile-nav ${isOpen ? "mobile-nav-open" : ""}`} role="dialog" aria-modal="true">

        {/* Close button */}
        <button className="mobile-nav-close" onClick={close} aria-label="Close menu">
          ✕
        </button>

        {/* Brand name inside the panel — links home, same as the desktop logo */}
        <Link to="/" onClick={close} style={{ textDecoration: "none", color: "inherit" }}>
          <p className="mobile-nav-brand">Bob's Cookies 🍪</p>
        </Link>

        <nav className="mobile-nav-links">
          <Link to="/menu"    onClick={close}>Menu</Link>
          <Link to="/bundles" onClick={close}>Bundles</Link>
          <Link to="/contact" onClick={close}>Contact</Link>
          <Link to="/about"   onClick={close}>About</Link>

          {/* Cart with item count badge */}
          <Link to="/cart" onClick={close}>
            Cart
            {cart.length > 0 && (
              <span className="cartAmount" style={{ marginLeft: "8px" }}>
                {cart.length}
              </span>
            )}
          </Link>

          {/* ── Auth-dependent links ── */}
          {token ? (
            <>
              {/* Show birthday cake on the user's birthday */}
              <Link to="/profile" onClick={close}>
                {isBirthday ? "🎂 " : ""}Profile
              </Link>
              <Link to="/orders/history" onClick={close}>Order History</Link>
              <Link to="/rewards"        onClick={close}>Rewards</Link>
              {isAdmin && <Link to="/admin" onClick={close}>Admin</Link>}
              <button onClick={() => closeAndRun(logout)}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/register" onClick={close}>Sign Up</Link>
              <Link to="/login"    onClick={close}>Log In</Link>
            </>
          )}

          {/* Theme toggle inside the mobile panel */}
          <button
            onClick={() => { toggleTheme(); }}
            style={{ color: "var(--gold)", borderColor: "rgba(201,150,58,0.3)" }}
          >
            {theme === "dark" ? "☀️  Light Mode" : "🌙  Dark Mode"}
          </button>
        </nav>
      </div>
    </>
  );
}

export default HamburgerMenu;
