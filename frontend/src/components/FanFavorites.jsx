import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import useScrollReveal from "../hooks/useScrollReveal";
import CookieImage from "./CookieImage";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// FanFavorites — extracted out of Home.jsx unchanged (same state, same two
// effects, same JSX) so it can be conditionally MOUNTED rather than just
// conditionally rendered. React only runs a component's effects while it's
// mounted — so while the Spooky Lineup takeover is active and this component
// isn't rendered at all, its /fan-favorites fetch and 10s rotation timer
// genuinely don't run, instead of quietly ticking in the background behind
// a hidden section. See spookyLineup.js for the on/off switch (in Home.jsx).
//
// onFirstLoad (optional): Home.jsx's hero photo used to fall back to
// fanFavorites[0]?.image when no Cookie of the Week was set — that state
// lived in Home.jsx itself before this extraction. Reporting the first
// favorite's image up through this callback preserves that exact fallback
// without Home.jsx running its own second /fan-favorites fetch.
function FanFavorites({ onFirstLoad }) {
  const [current, setCurrent] = useState(0);
  const [fanFavorites, setFanFavorites] = useState([]);  // admin-editable, from /fan-favorites

  const cotmRef = useScrollReveal({ delay: 100 });

  useEffect(() => {
    if (fanFavorites.length < 2) return;   // nothing to rotate to
    const timer = setInterval(() => {
      setCurrent(prev => (prev + 1) % fanFavorites.length);
    }, 10000);
    return () => clearInterval(timer);
  }, [fanFavorites.length]);

  // Fetch the Fan Favorites carousel (admin-editable) from the backend
  useEffect(() => {
    fetch(`${API}/fan-favorites`)
      .then(r => r.json())
      .then(data => {
        const list = Array.isArray(data) ? data : [];
        setFanFavorites(list);
        if (onFirstLoad) onFirstLoad(list[0]?.image || null);
      })
      .catch(() => {});
  }, []);

  const cookie = fanFavorites[current];
  if (!cookie) return null;

  return (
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
  );
}

export default FanFavorites;
