// Bundles.jsx — main selling page.
// Regular Packs / Party Packs: customer uses +/− to fill the box to the exact count.
// Samplers: Bob picks the flavors, customer chooses how many boxes.

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Spinner from "../components/Spinner";
import CookieImage from "../components/CookieImage";
import Icon from "../components/Icon";
import { halloweenVisibleCookies, halloweenDisplayName } from "../halloween";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Bundles({ addToCart, showToast }) {
  const [cookies, setCookies]           = useState([]);
  const [bundles, setBundles]           = useState([]);
  const [loading, setLoading]           = useState(true);
  const [availability, setAvailability] = useState(null);

  // samplerQty[bundleId] = how many boxes the customer wants
  const [samplerQty, setSamplerQty] = useState({});
  // flavorPicks[bundleId][flavorName] = count chosen
  const [flavorPicks, setFlavorPicks] = useState({});
  const [errors, setErrors] = useState({});

  useEffect(() => { document.title = "Bob's Cookies | Order Bundles"; }, []);

  useEffect(() => {
    Promise.all([
      fetch(`${API}/cookies`).then(r => r.json()),
      fetch(`${API}/bundles`).then(r => r.json()),
      fetch(`${API}/availability`).then(r => r.json()),
    ]).then(([cookieData, bundleData, availData]) => {
      setCookies(Array.isArray(cookieData) ? halloweenVisibleCookies(cookieData.filter(c => c.instock)) : []);
      setBundles(Array.isArray(bundleData) ? bundleData : []);
      setAvailability(availData);
      setLoading(false);
    });
  }, []);

  const soldOut = availability && (!availability.is_open || availability.remaining <= 0);

  // ── Sampler helpers ────────────────────────────────────────────────────────
  function getSamplerQty(id) { return samplerQty[id] || 1; }
  function stepSamplerQty(id, dir) {
    setSamplerQty(prev => ({ ...prev, [id]: Math.max(1, (prev[id] || 1) + dir) }));
  }

  // ── Build-your-own helpers ─────────────────────────────────────────────────
  function getPicks(id) { return flavorPicks[id] || {}; }
  function pickedCount(id) {
    return Object.values(getPicks(id)).reduce((s, n) => s + n, 0);
  }
  function adjustFlavor(bundleId, flavor, dir, max) {
    setFlavorPicks(prev => {
      const curr   = { ...(prev[bundleId] || {}) };
      const others = Object.entries(curr)
        .filter(([k]) => k !== flavor)
        .reduce((s, [, v]) => s + v, 0);
      const next = (curr[flavor] || 0) + dir;
      if (next < 0 || next + others > max) return prev;
      if (next === 0) delete curr[flavor]; else curr[flavor] = next;
      return { ...prev, [bundleId]: curr };
    });
    setErrors(prev => ({ ...prev, [bundleId]: "" }));
  }

  // ── Add sampler to cart ────────────────────────────────────────────────────
  function handleAddSampler(bundle) {
    if (soldOut) { setErrors(p => ({ ...p, [bundle.id]: "Sold out for today!" })); return; }
    const qty = getSamplerQty(bundle.id);
    addToCart({
      bundleId: bundle.id, bundleName: bundle.name, category: "sampler",
      bundleQty: qty, cookieCount: qty * bundle.quantity,
      flavor: "Mixed flavors by Bob",
      price: parseFloat((qty * bundle.price).toFixed(2)), savings: 0,
    });
    if (showToast) showToast(`${qty > 1 ? `${qty}× ` : ""}${bundle.name} added! 🍪`);
  }

  // ── Add build-your-own to cart ─────────────────────────────────────────────
  function handleAddBuild(bundle) {
    if (soldOut) { setErrors(p => ({ ...p, [bundle.id]: "Sold out for today!" })); return; }
    const picks = getPicks(bundle.id);
    const count = pickedCount(bundle.id);
    if (count < bundle.quantity) {
      const need = bundle.quantity - count;
      setErrors(p => ({ ...p, [bundle.id]: `Select ${need} more cookie${need !== 1 ? "s" : ""}.` }));
      return;
    }
    const flavorStr = Object.entries(picks)
      .filter(([, q]) => q > 0)
      .map(([name, q]) => q > 1 ? `${name} ×${q}` : name)
      .join(", ");
    addToCart({
      bundleId: bundle.id, bundleName: bundle.name, category: bundle.category,
      bundleQty: 1, cookieCount: bundle.quantity,
      flavors: picks, flavor: flavorStr,
      price: bundle.price, savings: bundle.savings || 0,
    });
    setFlavorPicks(prev => ({ ...prev, [bundle.id]: {} }));
    if (showToast) showToast(`${bundle.name} added! 🍪`);
  }

  // ── Availability ───────────────────────────────────────────────────────────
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

  // ── Card image ──────────────────────────────────────────────────────────
  // One cohesive photo per card, not a collage — bundles don't have a
  // dedicated photo of their own yet (BundleModel has no image column), so
  // this uses `bundle.image` the moment the backend adds one, and falls
  // back to a single representative flavor photo (rotated by index, so a
  // grid of cards doesn't all show the same shot) until then. See the
  // final-pass report for the actual photography this needs: one image per
  // bundle showing that bundle's real cookie count (2/4/8/etc.), not a
  // generic flavor photo standing in for the whole box.
  function renderBundleImage(bundle, index) {
    const fallback = cookies.length ? cookies[index % cookies.length] : null;
    const src  = bundle.image || fallback?.image;
    const name = bundle.image ? bundle.name : halloweenDisplayName(fallback?.name || bundle.name);
    if (!src) return null;
    return (
      <div className="bundle-card-image">
        <CookieImage src={src} name={name} width={500} height={375} />
      </div>
    );
  }

  // ── Build-your-own card ────────────────────────────────────────────────────
  function renderBuildCard(bundle, index) {
    const picks = getPicks(bundle.id);
    const count = pickedCount(bundle.id);
    const need  = bundle.quantity - count;
    const done  = count === bundle.quantity;
    const error = errors[bundle.id];

    return (
      <div key={bundle.id} className={`bundle-card ${soldOut ? "bundle-card-soldout" : ""}`}>
        {soldOut && <span className="bundle-sold-out-overlay">Sold Out Today</span>}
        {renderBundleImage(bundle, index)}

        <div className="bundle-card-body">
          <div className="bundle-header">
            <h3 className="bundle-name">{bundle.name}</h3>
            <span className="bundle-cookie-count">{bundle.quantity} cookies</span>
          </div>

          <p className="bundle-description">{bundle.description}</p>

          <div className="bundle-price-row">
            <span className="bundle-price">${bundle.price.toFixed(2)}</span>
            <span className="bundle-per-cookie">
              ${(bundle.price / bundle.quantity).toFixed(2)}/cookie
            </span>
          </div>

          <div className="bundle-divider" />

          <div className="bundle-flavor-picker">
            <div className="bundle-flavor-picker-header">
              <span className="bundle-flavor-label">Pick your flavors</span>
              <span className={`bundle-flavor-tally${done ? " bundle-flavor-tally-done" : ""}`}>
                {count} of {bundle.quantity} selected
              </span>
            </div>

            {cookies.map(cookie => (
              <div key={cookie.id} className="bundle-flavor-row">
                <span className="bundle-flavor-row-name">
                  <span className="bundle-flavor-thumb">
                    <CookieImage src={cookie.image_square || cookie.image} name={halloweenDisplayName(cookie.name)} width={80} height={80} />
                  </span>
                  {halloweenDisplayName(cookie.name)}
                </span>
                <div className="bundle-stepper">
                  <button
                    className="bundle-stepper-btn"
                    onClick={() => adjustFlavor(bundle.id, cookie.name, -1, bundle.quantity)}
                    disabled={!(picks[cookie.name] > 0)}
                  >−</button>
                  <span className="bundle-stepper-count">{picks[cookie.name] || 0}</span>
                  <button
                    className="bundle-stepper-btn"
                    onClick={() => adjustFlavor(bundle.id, cookie.name, 1, bundle.quantity)}
                    disabled={done}
                  >+</button>
                </div>
              </div>
            ))}
          </div>

          {error && <p className="bundle-error">{error}</p>}

          <button
            className="bundle-add-btn"
            onClick={() => handleAddBuild(bundle)}
            disabled={soldOut || !done}
            style={{ opacity: (soldOut || !done) ? 0.45 : 1, cursor: (soldOut || !done) ? "not-allowed" : "pointer" }}
          >
            {soldOut ? "Sold Out Today" : !done ? `Select ${need} more cookie${need !== 1 ? "s" : ""}` : "Build Your Box"}
          </button>
        </div>
      </div>
    );
  }

  // ── Sampler card ──────────────────────────────────────────────────────────
  function renderSamplerCard(bundle, index) {
    const qty   = getSamplerQty(bundle.id);
    const total = (qty * bundle.price).toFixed(2);
    const error = errors[bundle.id];

    return (
      <div key={bundle.id} className={`bundle-card ${bundle.badge ? "bundle-card-featured" : ""} ${soldOut ? "bundle-card-soldout" : ""}`}>
        {bundle.badge && <span className="bundle-badge">{bundle.badge}</span>}
        {soldOut       && <span className="bundle-sold-out-overlay">Sold Out Today</span>}
        {renderBundleImage(bundle, index)}

        <div className="bundle-card-body">
          <div className="bundle-header">
            <h3 className="bundle-name">{bundle.name}</h3>
            <span className="bundle-cookie-count">{bundle.quantity} cookies</span>
          </div>

          <p className="bundle-description">{bundle.description}</p>

          <div className="bundle-price-row">
            <span className="bundle-price">${bundle.price.toFixed(2)}</span>
            <span className="bundle-per-cookie">
              ${(bundle.price / bundle.quantity).toFixed(2)}/cookie
            </span>
          </div>

          <div className="bundle-divider" />

          <p className="bundle-mixed-note">Bob's top picks — mixed flavors selected by Bob</p>

          <div className="bundle-qty-row">
            <label className="bundle-flavor-label">How many boxes?</label>
            <div className="bundle-sampler-qty">
              <button className="bundle-stepper-btn" onClick={() => stepSamplerQty(bundle.id, -1)} disabled={qty <= 1}>−</button>
              <span className="bundle-stepper-count">{qty}</span>
              <button className="bundle-stepper-btn" onClick={() => stepSamplerQty(bundle.id,  1)}>+</button>
              {qty > 1 && <span className="bundle-qty-total">${total} total</span>}
            </div>
          </div>

          {error && <p className="bundle-error">{error}</p>}

          <button
            className="bundle-add-btn"
            onClick={() => handleAddSampler(bundle)}
            disabled={soldOut}
            style={{ opacity: soldOut ? 0.45 : 1, cursor: soldOut ? "not-allowed" : "pointer" }}
          >
            {soldOut ? "Sold Out Today" : "Order This Sampler"}
          </button>
        </div>
      </div>
    );
  }

  const regularPacks = bundles.filter(b => b.category === "everyday");
  const samplers     = bundles.filter(b => b.category === "sampler");
  const partyPacks   = bundles.filter(b => b.category === "party");

  return (
    <main>
      <section className="bundles-hero">
        <h1 className="bundles-hero-heading">Choose Your Bundle 🍪</h1>
        <p className="bundles-hero-text">
          Fresh baked to order. Pickup or delivery available.
        </p>
        {availability && (
          <div className={`availability-banner availability-banner-hero ${availClass()}`}>
            {availText()}
          </div>
        )}
        <div className="bundles-hero-links">
          <Link to="/menu" className="bundles-hero-link">Browse Flavors</Link>
          <Link to="/cart" className="bundles-hero-link bundles-hero-link-cart" style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            <Icon name="shopping-cart" size={15} /> View Cart
          </Link>
        </div>
      </section>

      {loading ? <Spinner /> : (
        <div className="bundles-page">

          {regularPacks.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Regular Packs</h2>
              <span className="section-crumb-trail" aria-hidden="true"><i /><i /><i /></span>
              <p className="bundle-section-subtext">Pick your flavors and fill your box</p>
              <div className="bundle-grid">{regularPacks.map((b, i) => renderBuildCard(b, i))}</div>
            </section>
          )}

          {samplers.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Samplers</h2>
              <span className="section-crumb-trail" aria-hidden="true"><i /><i /><i /></span>
              <p className="bundle-section-subtext">Let Bob curate the perfect mix for you</p>
              <div className="bundle-grid">{samplers.map((b, i) => renderSamplerCard(b, i + 1))}</div>
            </section>
          )}

          {partyPacks.length > 0 && (
            <section className="bundle-page-section">
              <h2 className="bundle-section-heading">Party Packs</h2>
              <span className="section-crumb-trail" aria-hidden="true"><i /><i /><i /></span>
              <p className="bundle-section-subtext">Bulk pricing for big gatherings — pick your flavors</p>
              <div className="bundle-grid">{partyPacks.map((b, i) => renderBuildCard(b, i + 2))}</div>
            </section>
          )}

          <section className="bundle-page-section bundle-contact-banner">
            <p className="bundle-contact-banner-text">
              Need something bigger or more custom?{" "}
              <Link to="/contact" className="bundle-contact-link">Contact us</Link> to discuss your order.
            </p>
          </section>

        </div>
      )}
    </main>
  );
}

export default Bundles;
