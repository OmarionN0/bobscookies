// Menu.jsx — showcases the available cookie flavors.
// Flip any card to see the full description and allergen info.
// Purchasing happens on the /bundles page, not here.

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CookieCard from "../components/Cookiecard";
import CookieCardSkeleton from "../components/CookieCardSkeleton";
import biscoffImg from "../components/biscoff.png";
import lemonImg from "../components/Lemon (2).png";
import redVImg from "../components/RedV.png";

const LOCAL_IMAGES = { biscoff: biscoffImg, lemon: lemonImg, red: redVImg };

function localImage(name) {
  const lower = name.toLowerCase();
  if (lower.includes("biscoff")) return LOCAL_IMAGES.biscoff;
  if (lower.includes("lemon"))   return LOCAL_IMAGES.lemon;
  if (lower.includes("red"))     return LOCAL_IMAGES.red;
  return null;
}

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Menu() {
  useEffect(() => { document.title = "Bob's Cookies | Our Menu"; }, []);

  const [cookies, setCookies]           = useState([]);
  const [searchCookie, setSearchCookie] = useState("");
  const [loading, setLoading]           = useState(true);
  const [availability, setAvailability] = useState(null);

  const filteredCookies = cookies.filter(c =>
    c.name.toLowerCase().includes(searchCookie.toLowerCase())
  );

  useEffect(() => {
    Promise.all([
      fetch(`${API}/cookies`).then(r => r.json()),
      fetch(`${API}/availability`).then(r => r.json()),
    ]).then(([cookieData, availData]) => {
      setCookies(Array.isArray(cookieData) ? cookieData : []);
      setAvailability(availData);
      setLoading(false);
    });
  }, []);

  function availClass() {
    if (!availability) return "";
    if (!availability.is_open || availability.remaining <= 0) return "avail-sold-out";
    if (availability.remaining <= 20) return "avail-low";
    return "avail-open";
  }
  function availText() {
    if (!availability) return "";
    if (!availability.is_open || availability.remaining <= 0) return "Sold out for today. See you tomorrow!";
    if (availability.remaining <= 20) return `Only ${availability.remaining} cookies left today!`;
    return `${availability.remaining} cookies remaining today!`;
  }

  return (
    <main>
      <h1>Our Menu</h1>

      {/* Daily availability banner */}
      {availability && (
        <div className={`availability-banner ${availClass()}`}>{availText()}</div>
      )}

      <p className="menu-section-subtext">
        Flip a card to see full details and allergen info.
        All flavors are available in every bundle.
      </p>

      <div className="menu-search-wrapper">
        <input
          type="text"
          placeholder="Search flavors..."
          value={searchCookie}
          onChange={e => setSearchCookie(e.target.value)}
          className="menu-search-input"
        />
      </div>

      {loading ? (
        /* ── Skeleton loading: 4 card placeholders ── */
        <div className="menu">
          {[...Array(4)].map((_, i) => <CookieCardSkeleton key={i} />)}
        </div>
      ) : (
        <>
          <div className="menu">
            {filteredCookies.map(cookie => (
              <CookieCard
                key={cookie.id}
                name={cookie.name}
                description={cookie.description}
                price={cookie.price}
                instock={cookie.instock}
                allergens={cookie.allergens}
                image={localImage(cookie.name) ?? cookie.image}
              />
            ))}
          </div>

          {/* Bottom banner directing customers to the Bundles page */}
          <div className="menu-bundle-banner">
            <h2 className="menu-banner-heading">Ready to order?</h2>
            <p className="menu-banner-text">Choose your bundle and pick your flavors</p>
            <Link to="/bundles">
              <button className="menu-banner-btn">View Bundles →</button>
            </Link>
          </div>
        </>
      )}
    </main>
  );
}

export default Menu;
