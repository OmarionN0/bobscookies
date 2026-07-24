// Order.jsx — the checkout form.
//
// Payment flow (Stripe hosted checkout):
//   1. Customer fills in name, email, delivery details, etc.
//   2. They click "Pay Now".
//   3. We call POST /create-checkout-session on our backend.
//   4. The backend creates a pending order in the DB and returns a Stripe URL.
//   5. We redirect the browser to that Stripe-hosted checkout page.
//   6. After payment, Stripe redirects the customer to /order-success.
//   7. Stripe ALSO sends a webhook to /webhook — that is where we actually
//      confirm payment and award points (the success URL can be faked; the
//      webhook cannot).

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import AllergenWarning from "../components/AllergenWarning";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const PICKUP_SLOTS = [
  "9:00 AM to 11:00 AM",
  "11:00 AM to 1:00 PM",
  "1:00 PM to 3:00 PM",
  "3:00 PM to 5:00 PM",
  "5:00 PM to 7:00 PM",
];

const MAX_GIFT_MSG = 200;

function Order({ cart, token, showToast, username }) {
  useEffect(() => { document.title = "Bob's Cookies | Place Your Order"; }, []);

  const [name, setName]                   = useState("");
  const [email, setEmail]                 = useState("");
  const [instructions, setInstructions]   = useState("");
  const [pickupTime, setPickupTime]       = useState(PICKUP_SLOTS[0]);
  const [referralCode, setReferralCode]   = useState("");
  const [rewardCode, setRewardCode]       = useState("");
  const [allergenConfirmed, setAllergenConfirmed] = useState(false);

  // ── Gift message state ─────────────────────────────────────────────────────
  const [isGift, setIsGift]               = useState(false);
  const [giftRecipient, setGiftRecipient] = useState("");
  const [giftMessage, setGiftMessage]     = useState("");

  // ── Stripe payment state ───────────────────────────────────────────────────
  // loading: true while we are creating the checkout session and redirecting
  const [loading, setLoading]             = useState(false);

  const totalPrice   = cart.reduce((sum, i) => sum + i.price, 0);
  const totalSavings = cart.reduce((sum, i) => sum + (i.savings || 0), 0);
  const totalCookies = cart.reduce((sum, i) => sum + (i.cookieCount || 0), 0);


  // ── handlePayment ─────────────────────────────────────────────────────────
  // Converts the cart into Stripe line items, creates a checkout session on
  // the backend, and redirects the browser to the Stripe-hosted checkout page.
  // The backend saves a pending order BEFORE we redirect so it persists even if
  // the customer abandons Stripe's checkout page.
  async function handlePayment(e) {
    e.preventDefault();

    if (cart.length === 0) {
      showToast("Your cart is empty");
      return;
    }
    if (!name.trim() || !email.trim()) {
      showToast("Please enter your name and email");
      return;
    }
    if (!allergenConfirmed) {
      showToast("Please confirm the allergen information");
      return;
    }

    setLoading(true);

    // Convert each cart item into a Stripe line item.
    // unit_amount is the price per SINGLE BOX in cents.
    // quantity is the number of boxes (bundleQty).
    const lineItems = cart.map(item => {
      const bqty          = item.bundleQty || 1;
      const unitPriceCents = Math.round((item.price / bqty) * 100);
      const flavorLabel   = item.flavor && item.flavor !== "Mixed flavors"
        ? ` (${item.flavor})`
        : "";
      return {
        name:        `${item.bundleName || item.name}${flavorLabel}`,
        description: `${item.cookieCount} cookies`,
        price_cents: unitPriceCents,
        quantity:    bqty,
      };
    });

    const orderDescription = cart.map(item => {
      const bqty = item.bundleQty || 1;
      return `${bqty > 1 ? `${bqty}x ` : ""}${item.bundleName || item.name}`;
    }).join(", ");

    // Structured per-flavor breakdown — powers the admin bake list and
    // flavor/revenue reports (separate from the Stripe-formatted lineItems above).
    const orderItems = cart.map(item => ({
      bundle_name:  item.bundleName || item.name,
      flavor:       item.flavor || "",
      cookie_count: item.cookieCount || 0,
      price:        item.price,
    }));

    try {
      const response = await fetch(
        `${API}/create-checkout-session?token=${token}`,
        {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items:            lineItems,
            order_items:      orderItems,
            description:      orderDescription,
            name:             name.trim(),
            email:            email.trim(),
            instructions:     instructions.trim(),
            delivery_method:  "pickup",
            delivery_address: "",
            pickup_time:      pickupTime,
            total_cookies:    totalCookies,
            is_gift:          isGift,
            gift_message:     isGift ? giftMessage : "",
            gift_recipient:   isGift ? giftRecipient : "",
            referral_code:    referralCode.trim(),
            reward_code:      rewardCode.trim(),
          }),
        }
      );

      const data = await response.json();

      if (data.checkout_url) {
        // Redirect the browser to the Stripe-hosted checkout page.
        // The customer pays there, then Stripe redirects back to /order-success.
        window.location.href = data.checkout_url;
      } else {
        const errMsg = data.detail || "Something went wrong. Please try again.";
        showToast(errMsg);
        setLoading(false);
      }
    } catch {
      showToast("Could not connect to the server. Please try again.");
      setLoading(false);
    }
  }


  return (
    <main>
      <h1>Place an Order</h1>

      {/* ── Bundle Summary (read-only) ──────────────────────────────────────── */}
      <section className="cart-page order-bundle-summary">
        <h2>Order Summary</h2>
        {cart.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>Your cart is empty. Add some bundles from the menu first!</p>
        ) : (
          <>
            {cart.map((item, i) => {
              const bqty = item.bundleQty && item.bundleQty > 1 ? item.bundleQty : null;
              return (
                <div key={i} className="cart-item order-summary-row">
                  <div style={{ textAlign: "left" }}>
                    <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                      {bqty ? `${bqty}x ` : ""}{item.bundleName || item.name}
                    </span>
                    <br />
                    <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>{item.flavor}</span>
                  </div>
                  <span style={{ color: "var(--gold)", fontWeight: 600 }}>${item.price.toFixed(2)}</span>
                </div>
              );
            })}
            <div className="order-totals">
              <div className="order-total-row"><span>Total cookies</span><span>{totalCookies}</span></div>
              {totalSavings > 0 && (
                <div className="order-total-row" style={{ color: "#4caf70" }}>
                  <span>You saved</span><span>${totalSavings.toFixed(2)} 🎉</span>
                </div>
              )}
              <div className="order-total-row order-total-final">
                <span>Order total</span><span>${totalPrice.toFixed(2)}</span>
              </div>
            </div>
          </>
        )}
      </section>

      {/* ── Pre-order allergen acknowledgment ──────────────────────────────── */}
      <div style={{ maxWidth: "820px", margin: "0 auto", padding: "0 20px" }}>
        <AllergenWarning mode="pre-order" onConfirm={setAllergenConfirmed} />
      </div>

      {/* ── Order details form ─────────────────────────────────────────────── */}
      <form className="order-form" onSubmit={handlePayment}>
        <div className="form-grid">

          {/* Name */}
          <div className="field-wrapper">
            <label htmlFor="name">Name</label>
            <input id="name" type="text" placeholder="Your name" value={name}
              onChange={e => setName(e.target.value)} required />
          </div>

          {/* Email */}
          <div className="field-wrapper">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" placeholder="Your email address" value={email}
              onChange={e => setEmail(e.target.value)} required />
          </div>

          {/* Special instructions */}
          <div className="field-wrapper full-width">
            <label htmlFor="instructions">Special Instructions</label>
            <textarea id="instructions"
              placeholder="Allergies, special requests, anything else we should know"
              value={instructions} onChange={e => setInstructions(e.target.value)} />
          </div>

          {/* ── Gift toggle ──────────────────────────────────────────────────── */}
          <div className="field-wrapper full-width">
            <label className="gift-toggle-label">
              <input type="checkbox" checked={isGift} onChange={e => setIsGift(e.target.checked)}
                style={{ accentColor: "var(--gold)", marginRight: "10px" }} />
              <span>This is a gift 🎁</span>
            </label>
          </div>

          {isGift && (
            <>
              <div className="field-wrapper">
                <label>Who is this gift for?</label>
                <input type="text" placeholder="Recipient's name" value={giftRecipient}
                  onChange={e => setGiftRecipient(e.target.value)} />
              </div>

              <div className="field-wrapper full-width">
                <label>Gift Message</label>
                <textarea
                  placeholder="Add a personal message (max 200 characters)"
                  value={giftMessage} maxLength={MAX_GIFT_MSG}
                  onChange={e => setGiftMessage(e.target.value)} />
                <p style={{
                  color:      giftMessage.length >= MAX_GIFT_MSG - 20 ? "#f97316" : "var(--muted)",
                  fontSize:   "0.78rem", textAlign: "right", marginTop: "4px",
                }}>
                  {MAX_GIFT_MSG - giftMessage.length} characters remaining
                </p>
              </div>

              {(giftRecipient || giftMessage) && (
                <div className="field-wrapper full-width">
                  <label>Preview</label>
                  <div className="gift-preview-card">
                    {giftRecipient && <p className="gift-preview-to">To: {giftRecipient}</p>}
                    <p className="gift-preview-msg">
                      {giftMessage || <em style={{ color: "var(--muted)" }}>Your message will appear here</em>}
                    </p>
                    <p className="gift-preview-from">From: Bob's Cookies 🍪</p>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Pickup time */}
          <div className="field-wrapper full-width">
            <label htmlFor="pickupTime">Pickup Time</label>
            <select id="pickupTime" value={pickupTime} onChange={e => setPickupTime(e.target.value)}>
              {PICKUP_SLOTS.map(slot => <option key={slot} value={slot}>{slot}</option>)}
            </select>
            <p style={{ color: "var(--gold)", marginTop: "8px", textAlign: "left", fontSize: "0.9rem" }}>
              ✅ Ready for pickup during your chosen window!
            </p>
          </div>

          {/* ── Pickup notice ──────────────────────────────────────────────── */}
          <div className="field-wrapper full-width">
            <p className="stripe-notice">
              After placing your order you will be contacted within 24 hours to arrange your pickup in the Starkville, MS area.
            </p>
          </div>

          {/* ── Referral code ──────────────────────────────────────────────── */}
          <div className="field-wrapper full-width referral-input-section">
            <label htmlFor="referralCode">Have a referral code? (optional)</label>
            <p>Enter a friend's code and you both earn 100 bonus points!</p>
            <input id="referralCode" type="text" placeholder="e.g. FriendName1234"
              value={referralCode} onChange={e => setReferralCode(e.target.value)} />
          </div>

          {/* ── Reward code ──────────────────────────────────────────────── */}
          <div className="field-wrapper full-width referral-input-section">
            <label htmlFor="rewardCode">Have a reward code? (optional)</label>
            <p>Claimed a reward on your <Link to="/rewards">Rewards</Link> page? Enter its code here to apply it.</p>
            <input id="rewardCode" type="text" placeholder="e.g. BC-A1B2C3D4"
              value={rewardCode} onChange={e => setRewardCode(e.target.value)} />
          </div>

        </div>

        {/* ── Stripe notice ── */}
        <div className="stripe-notice">
          <i className="ti ti-lock" style={{ color: "var(--gold)", marginRight: "6px" }} />
          Payments are secured by Stripe. We accept cards, Apple Pay, Google Pay and Cash App.
        </div>

        {/* ── Pay Now button ── */}
        {cart.length === 0 ? (
          <p style={{ color: "var(--muted)", textAlign: "center" }}>
            Add some bundles to your cart before placing an order.
          </p>
        ) : (
          <button
            type="submit"
            disabled={!allergenConfirmed || loading}
            style={{
              opacity:  allergenConfirmed && !loading ? 1 : 0.45,
              cursor:   allergenConfirmed && !loading ? "pointer" : "not-allowed",
            }}
          >
            {loading ? "Redirecting to payment..." : `Pay Now $${totalPrice.toFixed(2)}`}
          </button>
        )}
      </form>
    </main>
  );
}

export default Order;
