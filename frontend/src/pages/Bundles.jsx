// Bundles.jsx — the main selling page.
// Customers come here to choose a bundle, pick their flavor(s), set a quantity,
// and add to cart. This is a SEPARATE page from the Menu (which just shows flavors).

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Spinner from "../components/Spinner";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Bundles({ addToCart, showToast }) {

  const [cookies, setCookies]         = useState([]);
  const [bundles, setBundles]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [selections, setSelections]   = useState({});
  const [errors, setErrors]           = useState({});
  // Today's availability — disables Add to Cart when sold out
  const [availability, setAvailability] = useState(null);

  useEffect(() => { document.title = "Bob's Cookies | Order Bundles"; }, []);

  useEffect(() => {
    Promise.all([
      fetch(`${API}/cookies`).then(r => r.json()),
      fetch(`${API}/bundles`).then(r => r.json()),
      fetch(`${API}/availability`).then(r => r.json()),
    ]).then(([cookieData, bundleData, availData]) => {
      setCookies(Array.isArray(cookieData) ? cookieData : []);
      setBundles(Array.isArray(bundleData) ? bundleData : []);
      setAvailability(availData);
      setLoading(false);
    });
  }, []);

  const soldOut = availability && (!availability.is_open || availability.remaining <= 0);

  function getSel(id)          { return selections[id] || {}; }
  function updateSel(id, patch) {
    setSelections(prev => ({ ...prev, [id]: { ...getSel(id), ...patch } }));
    setErrors(prev => ({ ...prev, [id]: "" }));
  }
  function setError(id, msg)   { setErrors(prev => ({ ...prev, [id]: msg })); }

  // ── Add to cart ────────────────────────────────────────────────────────────
  function handleAdd(bundle) {
    if (soldOut) { setError(bundle.id, "Sorry, we are sold out for today!"); return; }

    const sel  = getSel(bundle.id);
    const bqty = Math.max(1, parseInt(sel.bundleQty) || 1);

    if (bundle.category === "custom") {
      const cqty = Math.max(4, parseInt(sel.cookieQty) || 4);
      if (cqty < 4)    { setError(bundle.id, "Minimum 4 cookies per order."); return; }
      if (!sel.flavor) { setError(bundle.id, "Please pick a flavor.");         return; }
      addToCart({ bundleId: bundle.id, bundleName: "Custom Box", category: "custom",
        bundleQty: 1, cookieCount: cqty, flavor: sel.flavor,
        price: parseFloat((cqty * 3.50).toFixed(2)), savings: 0 });
      if (showToast) showToast(`Custom Box (${cqty} × ${sel.flavor}) added to cart! 🍪`);
      return;
    }

    if (bundle.category === "sampler") {
      addToCart({ bundleId: bundle.id, bundleName: bundle.name, category: bundle.category,
        bundleQty: bqty, cookieCount: bqty * bundle.quantity, flavor: "Mixed flavors",
        price: parseFloat((bqty * bundle.price).toFixed(2)),
        savings: parseFloat((bqty * (bundle.savings || 0)).toFixed(2)) });
      if (showToast) showToast(`${bqty > 1 ? `${bqty}x ` : ""}${bundle.name} added to cart! 🍪`);
      return;
    }

    if (!sel.flavor) { setError(bundle.id, "Please pick a flavor."); return; }
    addToCart({ bundleId: bundle.id, bundleName: bundle.name, category: bundle.category,
      bundleQty: bqty, cookieCount: bqty * bundle.quantity, flavor: sel.flavor,
      price: parseFloat((bqty * bundle.price).toFixed(2)),
      savings: parseFloat((bqty * (bundle.savings || 0)).toFixed(2)) });
    if (showToast) showToast(`${bqty > 1 ? `${bqty}x ` : ""}${bundle.name} (${sel.flavor}) added to cart! 🍪`);
  }

  // ── Bundle card renderer ───────────────────────────────────────────────────
  function renderCard(bundle) {
    const sel            = getSel(bundle.id);
    const bqty           = Math.max(1, parseInt(sel.bundleQty) || 1);
    const error          = errors[bundle.id];
    const inStockCookies = cookies.filter(c => c.instock);
    const perCookiePrice = bundle.quantity > 0 ? (bundle.price / bundle.quantity).toFixed(2) : "3.50";
    const cookieQty      = Math.max(4, parseInt(sel.cookieQty) || 4);
    const customTotal    = (cookieQty * 3.50).toFixed(2);
    const bundleTotal    = (bqty * bundle.price).toFixed(2);
    const showTotal      = bundle.category !== "custom" && bqty > 1;

    return (
      <div key={bundle.id} className={`bundle-card ${bundle.badge ? "bundle-card-featured" : ""} ${soldOut ? "bundle-card-soldout" : ""}`}>

        {bundle.badge && <span className="bundle-badge">{bundle.badge}</span>}
        {soldOut       && <span className="bundle-sold-out-overlay">Sold Out Today</span>}

        <div className="bundle-header">
          <h3 className="bundle-name">{bundle.name}</h3>
          <span className="bundle-cookie-count">
            {bundle.category === "custom" ? "Min. 4 cookies" : `${bundle.quantity} cookies`}
          </span>
        </div>

        <div className="bundle-price-row">
          <span className="bundle-price">
            {bundle.category === "custom" ? `$${customTotal}` : `$${bundle.price.toFixed(2)}`}
          </span>
          {(bundle.savings || 0) > 0 && (
            <span className="bundle-savings-badge">Save ${bundle.savings.toFixed(2)}!</span>
          )}
        </div>

        {bundle.category !== "custom" && (
          <span className="bundle-per-cookie">${perCookiePrice} per cookie</span>
        )}

        <p className="bundle-description">{bundle.description}</p>

        <div className="bundle-flavor-section">
          {bundle.category === "sampler" ? (
            <div className="bundle-mixed-flavors">
              <span className="bundle-flavor-label">Flavors included</span>
              <span className="bundle-mixed-tag">Mixed flavors included 🍪</span>
            </div>
          ) : (
            <>
              <label className="bundle-flavor-label">Choose your flavor</label>
              <select className="bundle-flavor-select" value={sel.flavor || ""}
                onChange={e => updateSel(bundle.id, { flavor: e.target.value })}>
                <option value="">Pick a flavor...</option>
                {inStockCookies.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </>
          )}
        </div>

        {bundle.category === "custom" ? (
          <div className="bundle-qty-row">
            <label className="bundle-flavor-label">How many cookies?</label>
            <div className="bundle-qty-controls">
              <input type="number" min="4" value={sel.cookieQty || 4} className="bundle-qty-input"
                onChange={e => updateSel(bundle.id, { cookieQty: parseInt(e.target.value) || 4 })} />
              <span className="bundle-qty-total">${customTotal} total</span>
            </div>
          </div>
        ) : (
          <div className="bundle-qty-row">
            <label className="bundle-flavor-label">How many boxes?</label>
            <div className="bundle-qty-controls">
              <input type="number" min="1" value={sel.bundleQty || 1} className="bundle-qty-input"
                onChange={e => updateSel(bundle.id, { bundleQty: parseInt(e.target.value) || 1 })} />
              {showTotal && <span className="bundle-qty-total">${bundleTotal} total</span>}
            </div>
          </div>
        )}

        {error && <p className="bundle-error">{error}</p>}

        <button className="bundle-add-btn" onClick={() => handleAdd(bundle)} disabled={soldOut}
          style={{ opacity: soldOut ? 0.45 : 1, cursor: soldOut ? "not-allowed" : "pointer" }}>
          {soldOut ? "Sold Out Today" : "Add to Cart 🛒"}
        </button>
      </div>
    );
  }

  const everyday  = bundles.filter(b => b.category === "everyday");
  const samplers  = bundles.filter(b => b.category === "sampler");
  const partyPacks = bundles.filter(b => b.category === "party");
  const customBox  = bundles.filter(b => b.category === "custom");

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
      <section className="bundles-hero">
        <h1 className="bundles-hero-heading">Choose Your Bundle 🍪</h1>
        <p className="bundles-hero-text">
          Fresh baked to order. Minimum 4 cookies per order. Pickup or delivery available.
        </p>
        {availability && (
          <div className={`availability-banner availability-banner-hero ${availClass()}`}>
            {availText()}
          </div>
        )}
        <div className="bundles-hero-links">
          <Link to="/menu" className="bundles-hero-link">Browse Flavors</Link>
          <Link to="/cart" className="bundles-hero-link bundles-hero-link-cart">View Cart 🛒</Link>
        </div>
      </section>

      {loading ? <Spinner /> : (
        <div className="bundles-page">

          {everyday.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Everyday Boxes</h2>
              <p className="bundle-section-subtext">Pick your favorite flavor</p>
              <div className="bundle-grid">{everyday.map(renderCard)}</div>
            </section>
          )}

          {samplers.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Sampler Boxes</h2>
              <p className="bundle-section-subtext">Try a little of everything</p>
              <div className="bundle-grid">{samplers.map(renderCard)}</div>
            </section>
          )}

          {partyPacks.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Party Packs</h2>
              <p className="bundle-section-subtext">Feed the whole crew</p>
              <div className="bundle-grid">{partyPacks.map(renderCard)}</div>
            </section>
          )}

          {customBox.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Build Your Own Box</h2>
              <p className="bundle-section-subtext">Mix and match your favorites</p>
              <div className="bundle-grid bundle-grid-single">{customBox.map(renderCard)}</div>
            </section>
          )}

        </div>
      )}
    </main>
  );
}

export default Bundles;
