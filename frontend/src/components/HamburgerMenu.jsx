// HamburgerMenu.jsx — mobile-only navigation panel.
// Hidden on desktop via CSS. Shows a hamburger icon button that slides
// open a full-height panel from the right with all nav links inside.

import { useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import Icon from "./Icon";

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

      {/* ── Overlay + slide-in panel — portaled straight into document.body.
            .navibar (this button's ancestor) has backdrop-filter, which per
            spec makes it a containing block for position:fixed descendants.
            Left nested inside it, the panel's fixed positioning resolved
            against .navibar's box instead of the viewport, and its
            off-screen (closed-state) geometry bubbled up as real layout
            overflow on the document instead of being excluded the way a
            viewport-fixed element normally is — causing horizontal scroll
            on every page, even though the panel was never visible. Portaling
            it out from under .navibar restores normal fixed-to-viewport
            behavior; nothing about its own CSS or animation changed. ───── */}
      {createPortal(
        <>
          {isOpen && (
            <div className="mobile-overlay" onClick={close} aria-hidden="true" />
          )}

          <div className={`mobile-nav ${isOpen ? "mobile-nav-open" : ""}`} role="dialog" aria-modal="true">

            {/* Close button */}
            <button className="mobile-nav-close" onClick={close} aria-label="Close menu">
              <Icon name="x" size={20} />
            </button>

            {/* Brand name inside the panel — links home, same as the desktop logo */}
            <Link to="/" onClick={close} className="brand-mark" style={{ textDecoration: "none", color: "inherit" }}>
              <img src="/images/brand/bobs-cookie.png" alt="" className="cookie-mark" />
              <p className="mobile-nav-brand">Bob's Cookies</p>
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
                className="mobile-nav-theme-toggle"
                onClick={() => { toggleTheme(); }}
              >
                <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
                {theme === "dark" ? "Light Mode" : "Dark Mode"}
              </button>
            </nav>
          </div>
        </>,
        document.body
      )}
    </>
  );
}

export default HamburgerMenu;
