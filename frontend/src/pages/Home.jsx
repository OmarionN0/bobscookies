import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useScrollReveal from "../hooks/useScrollReveal";
import CookieImage from "../components/CookieImage";
import CookieQuiz from "../components/CookieQuiz";
import TikTokFeed from "../components/TikTokFeed";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// Builds the banner's marketing copy from the promo code's actual configured
// tiers — e.g. "4 for $14 or 2 for $7" — so editing tiers in the Promo Codes
// admin page (adding, removing, or reworking one) automatically updates this
// text instead of it silently drifting out of sync with what checkout
// actually enforces.
function firstBiteBannerCopy(promo) {
  const tierPhrases = promo.tiers.map(t => `${t.qualifying_cookie_count} for $${t.qualifying_price.toFixed(2).replace(/\.00$/, "")}`);
  const purchases    = tierPhrases.length > 1
    ? `${tierPhrases.slice(0, -1).join(", ")} or ${tierPhrases[tierPhrases.length - 1]}`
    : (tierPhrases[0] || "a qualifying box");
  const audience = promo.first_time_customers_only ? "New customers" : "Everyone";
  return `${audience} get a FREE extra cookie when you order ${purchases}.`;
}

function Home() {
  useEffect(() => { document.title = "Bob's Cookies | Fresh Baked in Starkville MS"; }, []);

  const [current, setCurrent] = useState(0);
  const [featured, setFeatured] = useState(null);        // Cookie of the Week
  const [fanFavorites, setFanFavorites] = useState([]);  // admin-editable, from /fan-favorites
  // The FIRSTBITE promo banner — null while loading or if the code is
  // currently disabled/outside its date window, per GET /promo-codes/FIRSTBITE.
  const [firstBitePromo, setFirstBitePromo] = useState(null);

  useEffect(() => {
    fetch(`${API}/promo-codes/FIRSTBITE`)
      .then(r => r.json())
      .then(data => { if (data && data.tiers?.length) setFirstBitePromo(data); })
      .catch(() => {});
  }, []);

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

      {/* ── FIRSTBITE promo banner — shown only while the code is active and
            in its date window (see /promo-codes/FIRSTBITE); copy reflects
            whatever tiers are actually configured in the admin panel ────── */}
      {firstBitePromo && (
        <section className="firstbite-banner">
          <h2 className="firstbite-banner-heading">FIRST BITE'S ON BOB 🍪</h2>
          <p className="firstbite-banner-text">{firstBiteBannerCopy(firstBitePromo)}</p>
          <p className="firstbite-banner-text">
            Use code <span className="firstbite-banner-code">{firstBitePromo.code}</span> at checkout.
          </p>
          <p className="firstbite-banner-note">
            Through {new Date(`${firstBitePromo.end_date}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.
          </p>
        </section>
      )}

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
