import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useScrollReveal from "../hooks/useScrollReveal";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const FAN_FAVORITES = [
  { name: "Brown Butter Toffee",
    description: "Rich brown butter dough packed with caramel toffee bits and finished with a pinch of sea salt.",
    img: "https://placehold.co/600x360" },
  { name: "Biscoff Dream",
    description: "Creamy Biscoff spread swirled through every bite with a crispy spiced cookie crumble on top.",
    img: "https://placehold.co/600x360" },
  { name: "Classic Chocolate Chip",
    description: "The one that started it all. Gooey semi-sweet chocolate chips in a buttery golden dough.",
    img: "https://placehold.co/600x360" },
  { name: "Strawberry Shortcake",
    description: "Soft vanilla cookie base loaded with freeze dried strawberries and a white chocolate drizzle.",
    img: "https://placehold.co/600x360" },
];

function Home() {
  useEffect(() => { document.title = "Bob's Cookies | Fresh Baked in Starkville MS"; }, []);

  const [current, setCurrent] = useState(0);
  const [featured, setFeatured] = useState(null);  // Cookie of the Week

  const cotmRef    = useScrollReveal({ delay: 100 });
  const cotmwRef   = useScrollReveal({ delay: 50 });

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrent(prev => (prev + 1) % FAN_FAVORITES.length);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Fetch the Cookie of the Week from the backend
  useEffect(() => {
    fetch(`${API}/featured`)
      .then(r => r.json())
      .then(data => { if (data && data.id) setFeatured(data); })
      .catch(() => {});
  }, []);

  const cookie = FAN_FAVORITES[current];

  return (
    <main>

      {/* ── Hero ── */}
      <section className="hero">
        <h1>Bob's Cookies</h1>
        <p>Freshly Baked Cookies</p>
      </section>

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

      {/* ── Fan Favorites carousel ─────────────────────────────────────────── */}
      <section className="cotm-section" ref={cotmRef}>
        <div className="cotm-card">
          <span className="cotm-badge">Fan Favorites</span>
          <img src={cookie.img} alt={cookie.name} className="fan-fav-img" />
          <h2>{cookie.name}</h2>
          <p className="cotm-description">{cookie.description}</p>
          <div className="fan-fav-dots">
            {FAN_FAVORITES.map((_, i) => (
              <button key={i}
                className={`fan-fav-dot ${i === current ? "dot-active" : ""}`}
                onClick={() => setCurrent(i)}
                aria-label={`View ${FAN_FAVORITES[i].name}`}
              />
            ))}
          </div>
          <Link to="/menu" className="cotm-order-btn">Order Now 🍪</Link>
        </div>
      </section>

    </main>
  );
}

export default Home;
