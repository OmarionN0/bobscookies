// Menu.jsx — showcases the available cookie flavors.
// Flip any card to see the full description and allergen info.
// "Order Now" quick-adds a default bundle of that flavor and jumps to the
// cart; the full flavor-mixing builder still lives on the /bundles page.

import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import CookieCard from "../components/Cookiecard";
import CookieCardSkeleton from "../components/CookieCardSkeleton";
import lemonImg from "../components/Lemon (2).png";
import { halloweenVisibleCookies, halloweenDisplayName } from "../halloween";
import { showSpookyLineup, nonSeasonalCookies } from "../spookyLineup";
import SpookyMenuPreview from "../components/SpookyMenuPreview";

// The bundle size "Order Now" quick-adds by default. Change this if order data
// shows a different pack size converts better than the 4-Pack.
const QUICK_ORDER_BUNDLE_CATEGORY = "everyday";
const QUICK_ORDER_BUNDLE_QUANTITY = 4;

// Only "lemon" still needs a local override — there's no Lemon flavor in the
// database yet. Biscoff, Red Velvet, Triple Chocolate, and Chocolate Fudge
// Brookie all now have real photos set directly on cookie.image in the DB.
const LOCAL_IMAGES = { lemon: lemonImg };

function localImage(name) {
  const lower = name.toLowerCase();
  if (lower.includes("lemon")) return LOCAL_IMAGES.lemon;
  return null;
}

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Menu({ addToCart, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Our Menu"; }, []);

  const navigate = useNavigate();
  const location = useLocation();

  // Scrolls to the seasonal section when arriving via /menu#spooky-lineup
  // (the homepage CTA). React Router's client-side navigation doesn't
  // trigger the browser's native hash-scroll the way a full page load
  // would, so this is the smallest manual equivalent — no new dependency.
  useEffect(() => {
    if (location.hash === "#spooky-lineup") {
      document.getElementById("spooky-lineup")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash]);

  const [cookies, setCookies]           = useState([]);
  const [bundles, setBundles]           = useState([]);
  const [searchCookie, setSearchCookie] = useState("");
  const [loading, setLoading]           = useState(true);
  const [availability, setAvailability] = useState(null);
  const [mostPopular, setMostPopular]   = useState(null);

  // October-exclusive flavors (e.g. "Witch's Brew") are hidden outside
  // Halloween Mode, and the four Spooky Lineup flavors never belong in the
  // permanent grid (they only ever appear in <SpookyMenuPreview> above) —
  // the single place both of those filters apply.
  const visibleCookies = nonSeasonalCookies(halloweenVisibleCookies(cookies));

  // Search matches whatever name is actually on screen (the October display
  // name when Halloween Mode is on, the real name otherwise).
  const filteredCookies = visibleCookies.filter(c =>
    halloweenDisplayName(c.name).toLowerCase().includes(searchCookie.toLowerCase())
  );

  useEffect(() => {
    Promise.all([
      fetch(`${API}/cookies`).then(r => r.json()),
      fetch(`${API}/bundles`).then(r => r.json()),
      fetch(`${API}/availability`).then(r => r.json()),
      fetch(`${API}/cookies/most-popular`).then(r => r.json()),
    ]).then(([cookieData, bundleData, availData, popularData]) => {
      setCookies(Array.isArray(cookieData) ? cookieData : []);
      setBundles(Array.isArray(bundleData) ? bundleData : []);
      setAvailability(availData);
      setMostPopular(popularData?.flavor ?? null);
      setLoading(false);
    });
  }, []);

  const soldOut = availability && (!availability.is_open || availability.remaining <= 0);

  // The default quick-add bundle — a "4 Pack" everyday box, all one flavor.
  const quickOrderBundle = bundles.find(
    b => b.category === QUICK_ORDER_BUNDLE_CATEGORY && b.quantity === QUICK_ORDER_BUNDLE_QUANTITY
  );

  // "Order Now" — quick-adds a full bundle of this single flavor and jumps
  // straight to the cart. The cart stays fully editable from there.
  function handleOrderNow(cookie) {
    if (!addToCart || !quickOrderBundle || soldOut) return;
    addToCart({
      bundleId: quickOrderBundle.id, bundleName: quickOrderBundle.name,
      category: quickOrderBundle.category, bundleQty: 1,
      cookieCount: quickOrderBundle.quantity,
      flavors: { [cookie.name]: quickOrderBundle.quantity }, flavor: cookie.name,
      price: quickOrderBundle.price, savings: quickOrderBundle.savings || 0,
    });
    if (showToast) showToast(`${quickOrderBundle.name} of ${halloweenDisplayName(cookie.name)} added! 🍪`);
    navigate("/cart");
  }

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
      {/* ── Seasonal Spooky Lineup preview — above the permanent menu, not
            mixed into it. Permanent grid below is completely unchanged.
            `cookies` is the RAW fetched list (not `visibleCookies`, which
            already excludes these) so the preview can look up each
            flavor's real price/stock once its product row exists — same
            addToCart/handleOrderNow path the permanent grid's cards use,
            no separate ordering logic. ───────────────────────────────── */}
      {showSpookyLineup && (
        <SpookyMenuPreview
          cookies={cookies}
          onOrderNow={addToCart ? handleOrderNow : undefined}
          orderNowDisabled={soldOut || !quickOrderBundle}
        />
      )}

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
                name={halloweenDisplayName(cookie.name)}
                description={cookie.description}
                price={cookie.price}
                instock={cookie.instock}
                allergens={cookie.allergens}
                image={localImage(cookie.name) ?? cookie.image}
                onOrderNow={addToCart ? () => handleOrderNow(cookie) : undefined}
                orderNowDisabled={soldOut || !quickOrderBundle}
                isMostPopular={cookie.name === mostPopular}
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
