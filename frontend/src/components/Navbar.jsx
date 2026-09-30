import { useState } from "react";
import { Link } from "react-router-dom";
import HamburgerMenu from "./HamburgerMenu";
import NotificationBell from "./NotificationBell";
import ProfileCookieIcon from "./ProfileCookieIcon";
import CookieMark from "./CookieMark";
import Icon from "./Icon";

// theme / toggleTheme come from App.jsx so the preference is shared site-wide
// isBirthday comes from App.jsx — true when today matches the user's saved birthday
// points comes from App.jsx — drives the glow on the profile cookie icon
function Navbar({ cart, token, username, logout, theme, toggleTheme, isBirthday, isAdmin, points }) {

  const [dropdownOpen, setDropdownOpen] = useState(false);

  return (
    <nav className="navibar">

      {/* Clicking the logo takes you home */}
      <div className="navi-left">
        <Link to="/" className="brand-mark" style={{ textDecoration: "none", color: "inherit" }}>
          {/* Once a real logo image lands at /images/halloween-logo.png (or a
              normal-mode equivalent), swap CookieMark for an <img> here —
              no other change needed. isHalloweenActive still applies (the
              mark's color inherits var(--gold), which halloween-mode already
              shifts orange), so this stays correct through October too. */}
          <CookieMark size={24} />
          <h2>Bob's Cookies</h2>
        </Link>
      </div>

      {/* ── Desktop navigation links (hidden on mobile via CSS) ── */}
      <div className="navi-links">
        <Link to="/menu">Menu</Link>
        <Link to="/bundles">Bundles</Link>
        <Link to="/contact">Contact</Link>
        <Link to="/about">About</Link>
        {/* This shows the number of items in the customer's cart */}
        <Link to="/cart" className="nav-icon-link">
          <Icon name="shopping-cart" />
          {cart.length > 0 && <span className="cartAmount"> {cart.length} </span>}
        </Link>
        <Link to="/order">Order</Link>

        {/* ── Dark / Light mode toggle ─────────────────────────────────
            sun icon shown in dark mode  (click to switch to light)
            moon icon shown in light mode (click to switch to dark)
        ─────────────────────────────────────────────────────────────── */}
        <button
          className="theme-toggle"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} />
        </button>

        {/* Notification bell — only shown when logged in */}
        {token && <NotificationBell token={token} />}

        {token ? (
          /* LOGGED IN — show username dropdown */
          <div className="profile-dropdown">
            <span
              style={{ color: "var(--gold)", cursor: "pointer" }}
              onClick={() => setDropdownOpen(!dropdownOpen)}
            >
              {/* Show a birthday cake next to the username on their special day */}
              {isBirthday && <span title="Happy Birthday!">🎂 </span>}
              <ProfileCookieIcon points={points} /> {username}
            </span>
            {dropdownOpen && (
              <div className="dropdown-menu">
                <Link to="/profile"        onClick={() => setDropdownOpen(false)}>Profile</Link>
                <Link to="/orders/history" onClick={() => setDropdownOpen(false)}>Order History</Link>
                <Link to="/rewards"        onClick={() => setDropdownOpen(false)}>Rewards</Link>
                {/* Only show Admin link to admin users */}
                {isAdmin && (
                  <Link to="/admin" onClick={() => setDropdownOpen(false)}>Admin</Link>
                )}
                <button onClick={() => { logout(); setDropdownOpen(false); }}>Logout</button>
              </div>
            )}
          </div>
        ) : (
          /* NOT LOGGED IN — show sign up/login dropdown */
          <div className="profile-dropdown">
            <i
              className="ti ti-user"
              style={{ color: "var(--gold)", fontSize: "22px", cursor: "pointer" }}
              onClick={() => setDropdownOpen(!dropdownOpen)}
            />
            {dropdownOpen && (
              <div className="dropdown-menu">
                <Link to="/register" onClick={() => setDropdownOpen(false)}>Sign Up</Link>
                <Link to="/login"    onClick={() => setDropdownOpen(false)}>Log In</Link>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Mobile controls (hamburger + theme toggle, visible only on mobile) ──
          The theme toggle sits next to the hamburger so users can still toggle
          dark/light mode without opening the full panel.
      ──────────────────────────────────────────────────────────────────────── */}
      <div className="mobile-controls">
        <button
          className="theme-toggle"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          <Icon name={theme === "dark" ? "sun" : "moon"} size={19} />
        </button>

        {/* Notification bell also shown on mobile */}
        {token && <NotificationBell token={token} />}

        <HamburgerMenu
          cart={cart} token={token} username={username}
          logout={logout} isBirthday={isBirthday} isAdmin={isAdmin}
          theme={theme} toggleTheme={toggleTheme}
        />
      </div>

    </nav>
  );
}

export default Navbar;
