import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useState, useEffect } from "react";
import Navbar from "./components/Navbar";

// Import pages
import Home from "./pages/Home";
import Menu from "./pages/Menu";
import Bundles from "./pages/Bundles";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import About from "./pages/About";
import Contact from "./pages/Contact";
import Catering from "./pages/Catering";
import OrderSuccess from "./pages/OrderSuccess";
import Order from "./pages/Order";
import Cart from "./pages/Cart";
import Register from "./pages/Register";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import Profile from "./pages/Profile";
import OrderHistory from "./pages/OrderHistory";
import Rewards from "./pages/Rewards";
import AdminLayout from "./pages/AdminLayout";
import AdminOrders from "./pages/AdminOrders";
import AdminPickupSettings from "./pages/AdminPickupSettings";
import AdminLocations from "./pages/AdminLocations";
import AdminRewards from "./pages/AdminRewards";
import AdminMenu from "./pages/AdminMenu";
import AdminPromoCodes from "./pages/AdminPromoCodes";
import AdminComments from "./pages/AdminComments";
import AdminTikTok from "./pages/AdminTikTok";
import AdminBusiness from "./pages/AdminBusiness";
import AdminInventory from "./pages/AdminInventory";
import Footer from "./components/Footer";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import CookiePolicy from "./pages/CookiePolicy";
import RefundPolicy from "./pages/RefundPolicy";
import Toast from "./components/Toast";

// Subtle ambient floating cookies in the background
import FloatingCookies from "./components/FloatingCookies";
import FloatingCookiesHalloween from "./components/FloatingCookiesHalloween";
import HalloweenJumpScare from "./components/HalloweenJumpScare";
import { isHalloweenActive } from "./halloween";

// PWA install banner — shown after 3 visits on compatible browsers
import InstallPrompt from "./components/InstallPrompt";

// First-visit allergen warning modal
import AllergenWarning from "./components/AllergenWarning";

// Cookie consent banner (bottom of screen)
import CookieConsent from "./components/CookieConsent";

// API base URL from Vite environment variable — set in frontend/.env
const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// ── Global fetch interceptor (Security Feature 4) ─────────────────────────────
// Wraps the native fetch so that any 401 response from our backend automatically
// clears the session and fires an "auth:unauthorized" event.
// This handles the case where the backend invalidates a token (e.g. after a
// password change) without the user doing anything — they are signed out
// cleanly and redirected to the login page on their next API call.
//
// The interceptor is applied once at module level so all components
// automatically benefit without any changes to their fetch calls.
const _originalFetch = window.fetch.bind(window);
window.fetch = async function (...args) {
  const response = await _originalFetch(...args);
  // Only intercept 401s from our own backend to avoid false-positives from
  // third-party requests (CDN fonts, Unsplash images, etc.)
  const url = typeof args[0] === "string" ? args[0] : (args[0]?.url ?? "");
  if (response.status === 401 && url.includes(API)) {
    window.dispatchEvent(new CustomEvent("auth:unauthorized"));
  }
  return response;
};


function App() {

  const location = useLocation();

  // ── Cart — persisted to localStorage so it survives page refreshes ────────
  const [cart, setCart] = useState(() => {
    try {
      const saved = localStorage.getItem("bobscookies-cart");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Save cart to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem("bobscookies-cart", JSON.stringify(cart));
  }, [cart]);


  // ── Token — persisted so users stay logged in after browser refresh ───────
  const [token, setToken] = useState(() => {
    return localStorage.getItem("bobscookies-token") || null;
  });

  // Sync token to localStorage whenever it changes
  useEffect(() => {
    if (token) {
      localStorage.setItem("bobscookies-token", token);
    } else {
      localStorage.removeItem("bobscookies-token");
    }
  }, [token]);


  // ── Username — persisted alongside the token ──────────────────────────────
  const [username, setUsername] = useState(() => {
    return localStorage.getItem("bobscookies-username") || null;
  });

  // Sync username to localStorage whenever it changes
  useEffect(() => {
    if (username) {
      localStorage.setItem("bobscookies-username", username);
    } else {
      localStorage.removeItem("bobscookies-username");
    }
  }, [username]);


  const [toast, setToast] = useState(null);

  // ── Handle global 401 "session expired" events ────────────────────────────
  // When any API call returns 401, the fetch interceptor above fires this event.
  // We clear all auth state and local storage so the user is fully signed out.
  // ProtectedRoute then automatically redirects them to /login.
  useEffect(() => {
    function handleUnauthorized() {
      setToken(null);
      setUsername(null);
      setCart([]);
      localStorage.removeItem("bobscookies-token");
      localStorage.removeItem("bobscookies-username");
      localStorage.removeItem("bobscookies-cart");
      setToast("Session expired. Please log in again.");
    }
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("auth:unauthorized", handleUnauthorized);
  }, []);

  // ── Allergen warning (first visit) ────────────────────────────────────────
  // Shows once per browser unless the user checks "Do not show again".
  const [showAllergenWarning, setShowAllergenWarning] = useState(
    () => localStorage.getItem("bobscookies-allergen-acknowledged") !== "true"
  );

  // ── Cookie consent banner ─────────────────────────────────────────────────
  const [showCookieConsent, setShowCookieConsent] = useState(
    () => localStorage.getItem("bobscookies-cookie-consent") !== "accepted"
  );

  function acceptCookieConsent() {
    localStorage.setItem("bobscookies-cookie-consent", "accepted");
    setShowCookieConsent(false);
  }


  // ── Dark / Light mode ─────────────────────────────────────────────────────
  // Read saved preference from localStorage on first render; default to "dark"
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");

  // Apply / remove the "light-mode" class on <body> whenever theme changes,
  // and persist the choice so it survives page refreshes
  useEffect(() => {
    document.body.classList.toggle("light-mode", theme === "light");
    localStorage.setItem("theme", theme);
  }, [theme]);

  function toggleTheme() {
    setTheme(prev => (prev === "dark" ? "light" : "dark"));
  }


  // ── Halloween Mode ─────────────────────────────────────────────────────────
  // isHalloweenActive is computed once from halloween.js (date/env-based, not
  // a user preference) — this just applies the "halloween-mode" CSS-variable
  // override on <body>, same mechanism as light-mode above. Every other
  // Halloween-specific piece of the site (logo, floating cookies, jump-scare,
  // flavor names) reads isHalloweenActive directly from halloween.js.
  useEffect(() => {
    document.body.classList.toggle("halloween-mode", isHalloweenActive);
  }, []);

  // ── Floating-cookie "safe zone" ───────────────────────────────────────────
  // The ambient floating-cookie background otherwise drifts across the whole
  // page. Rather than removing it, a CSS mask (see .floating-cookies-wrapper
  // in style.css) fades it out specifically in the center column each page
  // type's content occupies, full page height, leaving it visible in the
  // margins as atmosphere rather than something drifting over controls.
  //
  // Two widths: auth pages (Login/Register/Forgot Password) have a narrow
  // ~420-640px form, so get a narrow mask; everything else with real
  // controls/forms in a centered column (checkout, profile, rewards, order
  // history, contact) gets a wider one matching that content's own max-width.
  // Grid-based pages (Home/Menu/Bundles) already fill most of the viewport
  // width with real content at typical sizes, so a center mask wouldn't
  // meaningfully change where cookies can drift — left unmasked.
  const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password"];
  const CONTENT_ROUTES = [
    "/order", "/cart", "/profile", "/rewards", "/orders/history",
    "/contact", "/catering", "/about",
  ];
  useEffect(() => {
    const path = location.pathname;
    document.body.classList.toggle("form-safe-zone", AUTH_ROUTES.includes(path));
    document.body.classList.toggle("content-safe-zone", CONTENT_ROUTES.includes(path));
  }, [location.pathname]);


  // ── Birthday Club — Navbar cake emoji ────────────────────────────────────
  // When the user logs in (token changes), fetch their profile to check if
  // today is their birthday. This drives the 🎂 icon in the Navbar.
  // We also read isAdmin here so the Admin nav link only shows for admins.
  const [isBirthday, setIsBirthday] = useState(false);
  const [isAdmin, setIsAdmin]       = useState(false);
  const [points, setPoints]         = useState(0);

  useEffect(() => {
    if (!token) {
      setIsBirthday(false);
      setIsAdmin(false);
      setPoints(0);
      return;
    }
    fetch(`${API}/me?token=${token}`)
      .then(res => res.json())
      .then(data => {
        // Birthday check
        if (data.birthday) {
          const today = new Date();
          const mm = String(today.getMonth() + 1).padStart(2, "0");
          const dd = String(today.getDate()).padStart(2, "0");
          setIsBirthday(data.birthday === `${mm}-${dd}`);
        } else {
          setIsBirthday(false);
        }
        // Admin flag — drives visibility of the Admin nav link
        setIsAdmin(Boolean(data.isAdmin));
        // Points — drives the glow on the navbar's profile cookie icon
        setPoints(data.points || 0);
      })
      .catch(() => { setIsBirthday(false); setIsAdmin(false); setPoints(0); });
  }, [token]);


  // addToCart receives bundle objects from Bundles.jsx.
  // Bundle items: bundleName, category, cookieCount, flavor, price, savings.
  function addToCart(item) {
    setCart(prev => [...prev, item]);
    showToast(`${item.bundleName || item.name} added to cart! 🍪`);
  }

  function removeFromCart(index) {
    setCart(cart.filter((item, i) => i !== index));
  }

  // clearCart — called by OrderSuccess after a successful Stripe payment.
  // Empties the cart both in React state and in localStorage so the customer
  // starts fresh for their next order.
  function clearCart() {
    setCart([]);
    localStorage.removeItem("bobscookies-cart");
  }

  // Logout clears everything from state AND localStorage
  function logout() {
    setToken(null);
    setUsername(null);
    setCart([]);
    localStorage.removeItem("bobscookies-cart");
    showToast("Logged out! See you soon 👋");
  }

  function showToast(message) {
    setToast(message);
  }

  return (
    <>
      {/* Ambient floating cookie background — sits behind all content.
          Halloween Mode swaps in the winged variant; same motion either way. */}
      {isHalloweenActive ? <FloatingCookiesHalloween /> : <FloatingCookies />}

      {/* Halloween Mode jump-scare + discount code reveal — waits for the
          allergen modal to clear first (it's also a first-visit full-screen
          modal; stacking both at once hides one behind the other and lets
          the jump-scare's auto-fade timer run out unseen). Mounts fresh
          (fresh timers) once nothing else is blocking it. */}
      {isHalloweenActive && !showAllergenWarning && <HalloweenJumpScare />}

      {/* First-visit allergen warning modal */}
      {showAllergenWarning && (
        <AllergenWarning
          mode="first-visit"
          onDismiss={() => setShowAllergenWarning(false)}
        />
      )}

      {/* Cookie consent banner at the bottom */}
      {showCookieConsent && (
        <CookieConsent onAccept={acceptCookieConsent} />
      )}

      {/* Navbar appears on every page — pass theme props for the toggle and isBirthday for the 🎂 */}
      <Navbar
        cart={cart}
        token={token}
        username={username}
        logout={logout}
        theme={theme}
        toggleTheme={toggleTheme}
        isBirthday={isBirthday}
        isAdmin={isAdmin}
        points={points}
      />

      {/* Routes decides which page to show based on the URL */}
      <Routes>
        <Route path="/"         element={<Home />} />
        {/* Menu shows flavors — "Order Now" quick-adds a default bundle to cart */}
        <Route path="/menu"     element={<Menu addToCart={addToCart} showToast={showToast} />} />
        {/* Bundles is the main selling page — all add-to-cart actions happen here */}
        <Route path="/bundles"  element={<Bundles addToCart={addToCart} showToast={showToast} />} />
        <Route path="/about"    element={<About />} />
        <Route path="/contact"  element={<Contact />} />
        <Route path="/catering" element={<Catering />} />
{/* Pass username so Order can include it in the share link after checkout */}
        <Route path="/order"    element={<ProtectedRoute token={token}><Order cart={cart} token={token} showToast={showToast} username={username} clearCart={clearCart} /></ProtectedRoute>} />
        <Route path="/cart"     element={<ProtectedRoute token={token}><Cart cart={cart} removeFromCart={removeFromCart} /></ProtectedRoute>} />
        <Route path="/register"        element={<Register setToken={setToken} setUsername={setUsername} showToast={showToast} />} />
        <Route path="/login"           element={<Login setToken={setToken} setUsername={setUsername} showToast={showToast} />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password"  element={<ResetPassword showToast={showToast} />} />
        {/* Stripe success redirect — clearCart is called here so the cart empties after checkout */}
        <Route path="/order-success" element={
          <ProtectedRoute token={token}>
            <OrderSuccess token={token} clearCart={clearCart} />
          </ProtectedRoute>
        } />
        <Route path="/profile"        element={<ProtectedRoute token={token}><Profile token={token} /></ProtectedRoute>} />
        <Route path="/orders/history" element={<ProtectedRoute token={token}><OrderHistory token={token} addToCart={addToCart} showToast={showToast} /></ProtectedRoute>} />
        <Route path="/rewards"        element={<ProtectedRoute token={token}><Rewards token={token} showToast={showToast} /></ProtectedRoute>} />
        {/* adminOnly + isAdmin means non-admins are redirected to home, not just non-logged-in users.
            Nested under AdminLayout for the persistent sidebar; bare /admin redirects to /admin/orders. */}
        <Route path="/admin" element={
          <ProtectedRoute token={token} adminOnly isAdmin={isAdmin}>
            <AdminLayout token={token} />
          </ProtectedRoute>
        }>
          <Route index                element={<Navigate to="/admin/orders" replace />} />
          <Route path="orders"          element={<AdminOrders token={token} showToast={showToast} />} />
          <Route path="pickup-settings" element={<AdminPickupSettings token={token} showToast={showToast} />} />
          <Route path="locations"       element={<AdminLocations token={token} showToast={showToast} />} />
          <Route path="rewards"         element={<AdminRewards token={token} />} />
          <Route path="menu"            element={<AdminMenu token={token} showToast={showToast} />} />
          <Route path="promo-codes"     element={<AdminPromoCodes token={token} showToast={showToast} />} />
          <Route path="comments"        element={<AdminComments token={token} showToast={showToast} />} />
          <Route path="tiktok"          element={<AdminTikTok token={token} showToast={showToast} />} />
          <Route path="business"        element={<AdminBusiness token={token} showToast={showToast} />} />
          <Route path="inventory"       element={<AdminInventory token={token} />} />
        </Route>
        <Route path="/privacy"        element={<PrivacyPolicy />} />
        <Route path="/terms"          element={<TermsOfService />} />
        <Route path="/cookie-policy"  element={<CookiePolicy />} />
        <Route path="/refunds"        element={<RefundPolicy />} />
      </Routes>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      {/* PWA install banner — sits above the footer, only shows when eligible */}
      <InstallPrompt />

      <Footer />
    </>
  );
}

export default App;
