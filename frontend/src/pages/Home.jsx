import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useScrollReveal from "../hooks/useScrollReveal";
import CookieImage from "../components/CookieImage";
import CookieQuiz from "../components/CookieQuiz";
import TikTokFeed from "../components/TikTokFeed";
import Icon from "../components/Icon";
import Comments from "../components/Comments";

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
  // Hero photo: whatever real cookie photography is already loaded —
  // Cookie of the Week first, falling back to the first Fan Favorite —
  // so the first thing a visitor sees is an actual cookie, not a graphic.
  const heroImage = featured?.image || fanFavorites[0]?.image || null;

  return (
    <main>

      {/* ── Hero — photography-led, no ambient glow/emoji ── */}
      <section className="hero">
        <div className="hero-photo">
          {heroImage
            ? <img src={heroImage} alt="Freshly baked Bob's Cookies" />
            : <div className="hero-photo-placeholder" />}
        </div>
        <div className="hero-text">
          <h1>Bob's Cookies</h1>
          <p>Rich, handmade cookies baked fresh in Starkville.</p>
          <Link to="/bundles" className="hero-cta">Order Now</Link>
        </div>
      </section>

      {/* ── FIRSTBITE promo banner — shown only while the code is active and
            in its date window (see /promo-codes/FIRSTBITE); copy reflects
            whatever tiers are actually configured in the admin panel.
            Editorial callout, not a bordered/gradient card. ───────────── */}
      {firstBitePromo && (
        <section className="firstbite-banner">
          <span className="firstbite-banner-eyebrow">Limited-Time Offer</span>
          <h2 className="firstbite-banner-heading">First Bites On Bob</h2>
          <p className="firstbite-banner-text">{firstBiteBannerCopy(firstBitePromo)}</p>
          <div className="firstbite-banner-code-row">
            <span className="firstbite-banner-code">{firstBitePromo.code}</span>
            <span className="firstbite-banner-note">
              Through {new Date(`${firstBitePromo.end_date}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}
            </span>
          </div>
        </section>
      )}

      {/* ── Cookie of the Week (only shown when admin has set one) ───────────
            Product photography and typography carry this section — no
            bordered/glowing card wrapping it. ───────────────────────────── */}
      {featured && (
        <section className="showcase-section" ref={cotmwRef}>
          <div className="showcase-inner">
            <div className="showcase-image-wrap">
              <img
                src={featured.image || "https://placehold.co/480x320"}
                alt={featured.name}
                className="showcase-image"
              />
            </div>
            <div className="showcase-details">
              <span className="showcase-eyebrow">Cookie of the Week</span>
              <h2 className="showcase-name">{featured.name}</h2>
              <p className="showcase-description">{featured.description}</p>
              {featured.featured_tagline && (
                <p className="showcase-tagline">"{featured.featured_tagline}"</p>
              )}
              {featured.allergens && (
                <p className="showcase-allergens">
                  <Icon name="alert-triangle" size={14} /> Contains: {featured.allergens}
                </p>
              )}
              <Link to="/bundles" className="cotm-order-btn">Order Now</Link>
            </div>
          </div>
        </section>
      )}

      {/* ── Fan Favorites carousel (only shown once favorites are loaded) ────
            Same photography-led treatment as Cookie of the Week, mirrored
            (image right, text left) so the two sections read as a deliberate
            editorial rhythm rather than one repeated component. ──────────── */}
      {cookie && (
        <section className="showcase-section" ref={cotmRef}>
          <div className="showcase-inner showcase-reverse">
            <div className="showcase-image-wrap">
              <CookieImage src={cookie.image} name={cookie.name} width={600} height={450} className="showcase-image" />
            </div>
            <div className="showcase-details">
              <span className="showcase-eyebrow">Fan Favorites</span>
              <h2 className="showcase-name">{cookie.name}</h2>
              <p className="showcase-description">{cookie.description}</p>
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
              <Link to="/menu" className="cotm-order-btn">Order Now</Link>
            </div>
          </div>
        </section>
      )}

      {/* ── "Which Bob's Cookie Are You?" quiz ──────────────────────────────── */}
      <CookieQuiz />

      {/* ── TikTok feed — below Fan Favorites and the Quiz, lazy-loaded ── */}
      <TikTokFeed />

      {/* ── Customer comments — lower portion of the homepage, after all the
            shopping content above, so it supports the journey instead of
            interrupting it. ──────────────────────────────────────────────── */}
      <Comments />

    </main>
  );
}

export default Home;
