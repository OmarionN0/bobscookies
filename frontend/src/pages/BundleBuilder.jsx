// BundleBuilder — lets customers build a completely custom cookie box.
// Pick exactly which flavors and how many of each.
//
// Pricing tiers (Feature 7):
//   1 to 3 cookies  → cannot checkout (minimum 4)
//   4 to 7 cookies  → $3.50 each
//   8 to 11 cookies → $3.25 each
//   12 or more      → $3.00 each

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Spinner from "../components/Spinner";
import useScrollReveal from "../hooks/useScrollReveal";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// Returns the per-cookie price based on total quantity
function pricePerCookie(total) {
  if (total < 4)  return 3.50;
  if (total < 8)  return 3.50;
  if (total < 12) return 3.25;
  return 3.00;
}

function totalPrice(selections) {
  const count = Object.values(selections).reduce((s, n) => s + n, 0);
  return count * pricePerCookie(count);
}

function totalSavings(selections) {
  const count = Object.values(selections).reduce((s, n) => s + n, 0);
  const base  = count * 3.50;
  return Math.max(0, base - totalPrice(selections));
}

function BundleBuilder({ addToCart, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Build Your Box"; }, []);

  const [cookies, setCookies]         = useState([]);
  const [loading, setLoading]         = useState(true);
  // selections: { [cookieId]: quantity }
  const [selections, setSelections]   = useState({});
  const [error, setError]             = useState("");

  const headerRef = useScrollReveal();

  useEffect(() => {
    fetch(`${API}/cookies`)
      .then(r => r.json())
      .then(d => { setCookies(Array.isArray(d) ? d.filter(c => c.instock) : []); setLoading(false); });
  }, []);

  // Total cookies across all selections
  const totalCount = Object.values(selections).reduce((s, n) => s + n, 0);
  const price      = totalPrice(selections);
  const savings    = totalSavings(selections);
  const canCheckout = totalCount >= 4;

  function increment(id) {
    setSelections(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
    setError("");
  }

  function decrement(id) {
    setSelections(prev => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) { delete next[id]; } else { next[id]--; }
      return next;
    });
  }

  function handleAddToCart() {
    if (!canCheckout) {
      setError("Minimum 4 cookies required. Add more to your box.");
      return;
    }

    // Build a flavor string like "2x Chocolate Chip, 3x Biscoff"
    const flavorParts = cookies
      .filter(c => selections[c.id])
      .map(c => `${selections[c.id]}x ${c.name}`);

    addToCart({
      bundleId:    null,
      bundleName:  "Custom Build",
      category:    "custom",
      bundleQty:   1,
      cookieCount: totalCount,
      flavor:      flavorParts.join(", "),
      price:       parseFloat(price.toFixed(2)),
      savings:     parseFloat(savings.toFixed(2)),
    });

    if (showToast) showToast("Your custom box was added to cart! 🍪");
    setSelections({});
    setError("");
  }

  // Visual box: grid of slots filled with selected cookies
  const BOX_SLOTS = 12;
  const filledSlots = [];
  cookies.forEach(c => {
    for (let i = 0; i < (selections[c.id] || 0); i++) filledSlots.push(c);
  });

  return (
    <main className="page-transition">
      <span className="accent-label">build your box</span>
      <h1 ref={headerRef}>Build Your Box</h1>

      {loading ? <Spinner /> : (
        <div className="builder-layout">

          {/* ── Left: Cookie selector ── */}
          <section className="builder-selector">
            <h2 className="builder-section-heading">Pick Your Flavors</h2>
            <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginBottom: "20px" }}>
              Click any cookie to add it. Minimum 4 cookies per order.
            </p>

            <div className="builder-cookie-grid">
              {cookies.map(cookie => {
                const qty = selections[cookie.id] || 0;
                return (
                  <div
                    key={cookie.id}
                    className={`builder-cookie-card ${qty > 0 ? "builder-cookie-selected" : ""}`}
                    onClick={() => increment(cookie.id)}
                  >
                    {cookie.image && (
                      <img src={cookie.image} alt={cookie.name} className="builder-cookie-img" />
                    )}
                    <span className="builder-cookie-name">{cookie.name}</span>
                    {qty > 0 && (
                      <span className="builder-cookie-qty-badge">{qty}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>


          {/* ── Right: Your box ── */}
          <section className="builder-box-panel">
            <h2 className="builder-section-heading">Your Box</h2>

            {/* Visual cookie grid */}
            <div className="builder-visual-grid">
              {[...Array(BOX_SLOTS)].map((_, i) => {
                const cookie = filledSlots[i];
                return (
                  <div key={i} className={`builder-slot ${cookie ? "builder-slot-filled" : ""}`}>
                    {cookie && (
                      <span title={cookie.name} style={{ fontSize: "1.2rem" }}>🍪</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Selected cookies with qty controls */}
            {Object.keys(selections).length === 0 ? (
              <p style={{ color: "var(--muted)", textAlign: "center", margin: "16px 0" }}>
                Your box is empty. Pick some flavors!
              </p>
            ) : (
              <div className="builder-selections">
                {cookies.filter(c => selections[c.id]).map(c => (
                  <div key={c.id} className="builder-selection-row">
                    <span className="builder-sel-name">{c.name}</span>
                    <div className="builder-qty-ctrl">
                      <button className="builder-qty-btn" onClick={() => decrement(c.id)}>
                        &#8722;
                      </button>
                      <span className="builder-qty-val">{selections[c.id]}</span>
                      <button className="builder-qty-btn" onClick={() => increment(c.id)}>
                        &#43;
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}


            {/* ── Bottom summary bar ── */}
            <div className="builder-summary">
              <div className="builder-summary-row">
                <span>Total cookies</span>
                <span>{totalCount}</span>
              </div>
              {savings > 0 && (
                <div className="builder-summary-row" style={{ color: "#4caf70" }}>
                  <span>You save</span>
                  <span>${savings.toFixed(2)}</span>
                </div>
              )}
              <div className="builder-summary-row builder-summary-total">
                <span>Total</span>
                <span>${price.toFixed(2)}</span>
              </div>
              {totalCount > 0 && totalCount < 4 && (
                <p style={{ color: "var(--gold)", fontSize: "0.82rem", textAlign: "center", marginTop: "6px" }}>
                  Add {4 - totalCount} more to reach the minimum
                </p>
              )}
              {totalCount >= 4 && (
                <p style={{ color: "var(--muted)", fontSize: "0.82rem", textAlign: "center", marginTop: "6px" }}>
                  {pricePerCookie(totalCount) === 3.00
                    ? "$3.00 per cookie — best tier!"
                    : pricePerCookie(totalCount) === 3.25
                    ? `$3.25 per cookie — add ${12 - totalCount} more to save even more`
                    : `$3.50 per cookie — add ${8 - totalCount} more to save`}
                </p>
              )}

              {error && <p style={{ color: "red", fontSize: "0.88rem", textAlign: "center" }}>{error}</p>}

              <button
                className={`builder-add-btn ${canCheckout ? "" : "builder-add-btn-disabled"}`}
                onClick={handleAddToCart}
                disabled={!canCheckout}
              >
                {canCheckout ? "Add to Cart 🛒" : "Add at Least 4 Cookies"}
              </button>

              <Link to="/cart" style={{ display: "block", textAlign: "center", marginTop: "10px", color: "var(--muted)", fontSize: "0.88rem" }}>
                View Cart
              </Link>
            </div>
          </section>

        </div>
      )}
    </main>
  );
}

export default BundleBuilder;
