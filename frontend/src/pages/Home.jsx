import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useScrollReveal from "../hooks/useScrollReveal";
import CookieImage from "../components/CookieImage";
import CookieQuiz from "../components/CookieQuiz";
import TikTokFeed from "../components/TikTokFeed";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// FIRSTBITE banner window — cosmetic only, based on the visitor's own device
// clock (just controls whether the banner bothers showing itself). The real
// eligibility/expiration enforcement happens server-side in main.py, checked
// against Central Time regardless of what this shows.
const FIRSTBITE_BANNER_START = new Date(2026, 8, 1);   // Sept 1, 2026 (JS months are 0-indexed)
const FIRSTBITE_BANNER_END   = new Date(2026, 8, 30, 23, 59, 59);

function Home() {
  useEffect(() => { document.title = "Bob's Cookies | Fresh Baked in Starkville MS"; }, []);

  const [current, setCurrent] = useState(0);
  const [featured, setFeatured] = useState(null);        // Cookie of the Week
  const [fanFavorites, setFanFavorites] = useState([]);  // admin-editable, from /fan-favorites

  const cotmRef    = useScrollReveal({ delay: 100 });
  const cotmwRef   = useScrollReveal({ delay: 50 });

  useEffect(() => {
    if (fanFavorites.length < 2) return;   // nothing to rotate to
    const timer = setInterval(() => {
      setCurrent(prev => (prev + 1) % fanFavorites.length);
    }, 10000);
    return () => clearInterval(timer);
  }, [fanFavorites.length]);

  // Fetch the Cookie of the Week from the backend
  useEffect(() => {
    fetch(`${API}/featured`)
      .then(r => r.json())
      .then(data => { if (data && data.id) setFeatured(data); })
      .catch(() => {});
  }, []);

  // Fetch the Fan Favorites carousel (admin-editable) from the backend
  useEffect(() => {
    fetch(`${API}/fan-favorites`)
      .then(r => r.json())
      .then(data => setFanFavorites(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const cookie = fanFavorites[current];

  return (
    <main>

      {/* ── Hero ── */}
      <section className="hero">
        <h1>Bob's Cookies</h1>
        <p>Freshly Baked Cookies</p>
      </section>

      {/* ── FIRSTBITE promo banner — September only ─────────────────────────── */}
      {(() => {
        const now = new Date();
        if (now < FIRSTBITE_BANNER_START || now > FIRSTBITE_BANNER_END) return null;
        return (
          <section className="firstbite-banner">
            <h2 className="firstbite-banner-heading">FIRST BITE'S ON BOB 🍪</h2>
            <p className="firstbite-banner-text">
              New customers get a FREE 5th cookie when you order 4 for $14.
            </p>
            <p className="firstbite-banner-text">
              Use code <span className="firstbite-banner-code">FIRSTBITE</span> at checkout.
            </p>
            <p className="firstbite-banner-note">September only.</p>
          </section>
        );
      })()}

      {/* ── Cookie of the Week (only shown when admin has set one) ─────────── */}
      {featured && (
        <section className="cotw-section" ref={cotmwRef}>
          <div className="cotw-inner">
            {/* Left: large image */}
            <div className="cotw-image-wrap">
              <img
                src={featured.image || "https://placehold.co/480x320"}
                alt={featured.name}
                className="cotw-image"
              />
            </div>
            {/* Right: details */}
            <div className="cotw-details">
              <span className="cotw-label">Cookie of the Week</span>
              <h2 className="cotw-name">{featured.name}</h2>
              <p className="cotw-description">{featured.description}</p>
              {featured.featured_tagline && (
                <p className="cotw-tagline">"{featured.featured_tagline}"</p>
              )}
              {featured.allergens && (
                <p className="cotw-allergens">⚠️ Contains: {featured.allergens}</p>
              )}
              <Link to="/bundles" className="cotm-order-btn cotw-order-btn">
                Order Now 🍪
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ── Fan Favorites carousel (only shown once favorites are loaded) ──── */}
      {cookie && (
        <section className="cotm-section" ref={cotmRef}>
          <div className="cotm-card">
            <span className="cotm-badge">Fan Favorites</span>
            <CookieImage src={cookie.image} name={cookie.name} width={600} height={360} className="fan-fav-img" />
            <h2>{cookie.name}</h2>
            <p className="cotm-description">{cookie.description}</p>
            {fanFavorites.length > 1 && (
              <div className="fan-fav-dots">
                {fanFavorites.map((f, i) => (
                  <button key={f.id}
                    className={`fan-fav-dot ${i === current ? "dot-active" : ""}`}
                    onClick={() => setCurrent(i)}
                    aria-label={`View ${f.name}`}
                  />
                ))}
              </div>
            )}
            <Link to="/menu" className="cotm-order-btn">Order Now 🍪</Link>
          </div>
        </section>
      )}

      {/* ── "Which Bob's Cookie Are You?" quiz ──────────────────────────────── */}
      <CookieQuiz />

      {/* ── TikTok feed — last, below Fan Favorites and the Quiz, lazy-loaded ── */}
      <TikTokFeed />

    </main>
  );
}

export default Home;
