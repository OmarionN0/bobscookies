// Order.jsx — the checkout form.
//
// Pay-at-pickup is the ONLY order path — Stripe online checkout has been
// retired (the backend endpoint/webhook are disabled, not deleted; see
// main.py). The flow:
//   1. We call POST /create-checkout-session with payment_method:
//      "pay_at_pickup" — the backend reserves the order (no online charge).
//   2. The response has pay_at_pickup: true, so we show a confirmation
//      message in place of the form instead of redirecting anywhere.
//   3. The customer pays in person (card, chip, or swipe) when they pick up.
//
// Pickup date is admin-controlled now, not customer-chosen — we fetch the
// single active next_pickup_date + available_time_slots from
// GET /pickup-settings and the customer just picks a slot. If nothing's
// configured, ordering is shown as paused rather than letting the form
// submit into a 400.

import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import AllergenWarning from "../components/AllergenWarning";
import OrderConfirmation from "../components/OrderConfirmation";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// ── Promo code (e.g. FIRSTBITE) ─────────────────────────────────────────────
// Which bundle/price qualifies is admin-managed now (see /admin/promo-codes),
// not hardcoded here — the frontend only learns it from a successful
// /promo/validate response (qualifying_cookie_count/qualifying_price on the
// matched tier). This just recomputes the eligible-flavor pool for that
// remembered tier so the cart-change effect below can notice, without another
// round trip, if the cart no longer covers it. The backend is the actual
// authority on eligibility (re-checked in full at submit time either way).
function tierEligibleFlavors(cart, qualifyingCookieCount, qualifyingPrice) {
  const pool = new Set();
  if (qualifyingCookieCount == null || qualifyingPrice == null) return pool;
  for (const item of cart) {
    if (item.cookieCount === qualifyingCookieCount
      && Math.abs(item.price - qualifyingPrice) < 0.01) {
      const flavors = item.flavors && Object.keys(item.flavors).length > 0
        ? Object.keys(item.flavors)
        : (item.flavor ? [item.flavor] : []);
      flavors.forEach(f => pool.add(f));
    }
  }
  return pool;
}

// Legacy Stripe redirect — kept intact but unreachable now that the backend
// always reserves the order instead (Stripe checkout is retired). Not
// deleted in case Stripe checkout is ever turned back on.
function redirectToStripeCheckout(url) {
  window.location.href = url;
}

const MAX_GIFT_MSG = 200;

function Order({ cart, token, showToast, username, clearCart }) {
  useEffect(() => { document.title = "Bob's Cookies | Place Your Order"; }, []);
  const navigate = useNavigate();

  const [name, setName]                   = useState("");
  const [email, setEmail]                 = useState("");
  const [instructions, setInstructions]   = useState("");
  const [referralCode, setReferralCode]   = useState("");
  const [rewardCode, setRewardCode]       = useState("");
  const [allergenConfirmed, setAllergenConfirmed] = useState(false);

  // ── Reward code live validation (preview, before final checkout) ───────────
  const [rewardValidation, setRewardValidation] = useState(null); // { valid, label, subtotal, discount_applied, tax, total_due } | { error }
  const [validatingReward, setValidatingReward] = useState(false);
  // Claimed-but-unused reward codes, offered as one-tap "Apply" buttons so
  // customers don't have to remember/copy a code from the Rewards page.
  const [savedRewardCodes, setSavedRewardCodes] = useState([]);
  useEffect(() => {
    if (!token) return;
    fetch(`${API}/rewards/my-redemptions?token=${token}`)
      .then(r => r.json())
      .then(data => setSavedRewardCodes(Array.isArray(data) ? data.filter(r => !r.used && !r.expired) : []))
      .catch(() => {});
  }, [token]);

  // ── Promo code (e.g. FIRSTBITE) — admin-managed, see /admin/promo-codes ───
  const [promoCode, setPromoCode]           = useState("");
  // { valid, code, eligible_flavors, free_cookie_count, qualifying_cookie_count,
  //   qualifying_price, subtotal, tax, total_due } | { error }
  const [promoValidation, setPromoValidation] = useState(null);
  const [validatingPromo, setValidatingPromo] = useState(false);
  // One chosen flavor per free cookie the matched tier grants (usually just 1).
  const [promoFlavors, setPromoFlavors]     = useState([]);

  // ── Pickup settings (admin-controlled date + slots) ─────────────────────────
  const [pickupSettings, setPickupSettings] = useState(null); // { next_pickup_date, available_time_slots } | null while loading
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [timeSlot, setTimeSlot] = useState("");

  useEffect(() => {
    fetch(`${API}/pickup-settings`)
      .then(res => res.json())
      .then(data => setPickupSettings(data))
      .catch(() => setPickupSettings({ next_pickup_date: null, available_time_slots: [] }))
      .finally(() => setSettingsLoading(false));
  }, []);

  // ── Pickup/delivery locations (admin-managed) ───────────────────────────────
  const [locations, setLocations] = useState([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationId, setLocationId] = useState("");

  // ── Per-location pickup dates ───────────────────────────────────────────────
  // A location with its own active dates requires picking one; a location
  // with none falls back entirely to the shared global next_pickup_date —
  // same "off = default" pattern as time slots, one tier up. Declared before
  // the locations-fetch effect below since it references setLocationDatesLoading.
  const [locationDates, setLocationDates] = useState([]);
  const [locationDatesLoading, setLocationDatesLoading] = useState(false);
  const [locationDateId, setLocationDateId] = useState("");

  useEffect(() => {
    fetch(`${API}/locations`)
      .then(res => res.json())
      .then(data => {
        const list = Array.isArray(data) ? data : [];
        setLocations(list);
        // Only one option — auto-select it, same as the read-only pickup date.
        if (list.length === 1) {
          setLocationId(String(list[0].id));
          setLocationDatesLoading(true);
        }
      })
      .catch(() => setLocations([]))
      .finally(() => setLocationsLoading(false));
  }, []);

  // Not requiring the shared default date/slots here — a location with its
  // own custom dates/hours can still be orderable even if the shared
  // defaults are empty. Only "no active location at all" fully pauses things.
  const orderingPaused = !settingsLoading && !locationsLoading && locations.length === 0;

  const selectedLocation = locations.find(l => String(l.id) === String(locationId)) || null;

  useEffect(() => {
    if (!locationId) return;
    fetch(`${API}/locations/${locationId}/dates`)
      .then(res => res.json())
      .then(data => {
        const list = Array.isArray(data) ? data : [];
        setLocationDates(list);
        // Only one option — auto-select it, same as the single-location case.
        if (list.length === 1) setLocationDateId(String(list[0].id));
      })
      .catch(() => setLocationDates([]))
      .finally(() => setLocationDatesLoading(false));
  }, [locationId]);

  const hasCustomDates    = locationDates.length > 0;
  const selectedDate      = locationDates.find(d => String(d.id) === String(locationDateId)) || null;
  const effectivePickupDate = hasCustomDates ? (selectedDate?.pickup_date || null) : (pickupSettings?.next_pickup_date || null);
  // A location with custom dates isn't "resolved" until one is actually
  // picked — its dates can carry completely different time slots, so there's
  // nothing sensible to show below until then.
  const dateResolved = hasCustomDates ? Boolean(selectedDate) : Boolean(effectivePickupDate);

  // 3-tier fallback: the chosen date's own slots > the location's own
  // default slots > the shared global default — mirrors the identical
  // fallback in main.py's create_checkout_session exactly.
  const effectiveSlots = !selectedLocation ? [] : (
    (selectedDate?.time_slots?.length ? selectedDate.time_slots : null)
    || (selectedLocation.time_slots?.length ? selectedLocation.time_slots : null)
    || (pickupSettings?.available_time_slots || [])
  );

  // A previously-picked date/slot may not exist for a newly-selected
  // location — cleared directly in the event handlers below (not an
  // effect), since this is just responding to a user action.
  function handleLocationChange(newLocationId) {
    setLocationId(newLocationId);
    setLocationDateId("");
    setLocationDates([]);
    setLocationDatesLoading(Boolean(newLocationId));
    setTimeSlot("");
  }

  function handleDateChange(newDateId) {
    setLocationDateId(newDateId);
    setTimeSlot("");
  }

  // ── Pay-at-pickup confirmation (shown instead of redirecting to Stripe) ────
  const [pickupConfirmation, setPickupConfirmation] = useState(null);

  // Edge cases: removing a qualifying box, or changing one's flavors, after
  // already applying a promo code must reset the selection rather than leave
  // it silently pointing at a flavor/quantity that's no longer actually in
  // the cart. Re-derives the eligible pool for the matched tier (remembered
  // from the last /promo/validate response) on every cart change, and clears
  // the applied promo the moment it stops covering the chosen flavor(s).
  // Skipped once an order is already confirmed — clearCart() below empties
  // the cart on success, which would otherwise trigger this same reset (and
  // its toast) right after a promo order that actually went through fine.
  useEffect(() => {
    if (pickupConfirmation || !promoValidation?.valid) return;
    const pool = tierEligibleFlavors(cart, promoValidation.qualifying_cookie_count, promoValidation.qualifying_price);
    // Only checks flavors actually picked so far — an unfilled picker (still
    // mid-selection) shouldn't itself count as "no longer covered".
    const chosenSoFar  = promoFlavors.filter(Boolean);
    const stillCovered = chosenSoFar.every(f => pool.has(f));
    if (pool.size === 0 || (chosenSoFar.length > 0 && !stillCovered)) {
      setPromoValidation(null);
      setPromoFlavors([]);
      showToast(`Your ${promoValidation.code} free cookie was reset because your cart changed — please re-check the code.`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart]);

  // ── Gift message state ─────────────────────────────────────────────────────
  const [isGift, setIsGift]               = useState(false);
  const [giftRecipient, setGiftRecipient] = useState("");
  const [giftMessage, setGiftMessage]     = useState("");

  // loading: true while we are reserving the order with the backend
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
    if (orderingPaused) {
      showToast("Ordering is temporarily paused — no pickup date is available right now");
      return;
    }
    if (!locationId) {
      showToast("Please select a pickup location");
      return;
    }
    if (hasCustomDates && !locationDateId) {
      showToast("Please select a pickup date");
      return;
    }
    if (!timeSlot) {
      showToast("Please select a pickup time slot");
      return;
    }
    if (promoValidation?.valid && promoFlavors.length !== promoValidation.free_cookie_count) {
      showToast(`Please choose ${promoValidation.free_cookie_count} free flavor(s) for ${promoValidation.code}`);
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
            payment_method:      "pay_at_pickup",
            time_slot_start:     timeSlot,
            location_id:         parseInt(locationId, 10),
            location_date_id:    hasCustomDates ? parseInt(locationDateId, 10) : null,
            total_cookies:    totalCookies,
            is_gift:          isGift,
            gift_message:     isGift ? giftMessage : "",
            gift_recipient:   isGift ? giftRecipient : "",
            referral_code:    referralCode.trim(),
            reward_code:      rewardCode.trim(),
            promo_code:       promoValidation?.valid ? promoValidation.code : "",
            free_flavors:     promoValidation?.valid ? promoFlavors : [],
          }),
        }
      );

      const data = await response.json();

      if (data.pay_at_pickup) {
        // No Stripe redirect — the order is reserved, show the confirmation
        // message in place of the form instead. Snapshot the cart/derived
        // totals now, since clearCart() below will empty the live `cart`
        // prop and we still need to render the items list.
        setPickupConfirmation({
          orderNumber:      data.order_number,
          message:          data.message,
          subtotal:         data.subtotal,
          discountApplied:  data.discount_applied,
          tax:              data.tax,
          totalDue:         data.total_due,
          rewardCode:       data.reward_code,
          items: (promoValidation?.valid && promoFlavors.length === promoValidation.free_cookie_count)
            ? [
                ...cart,
                ...promoFlavors.map(flavor => ({
                  bundleName: `${promoValidation.code} Free Cookie`, flavor,
                  cookieCount: 1, price: 0, isPromoFree: true, promoCode: promoValidation.code,
                })),
              ]
            : cart,
          totalSavings,
          // +N for the free cookie(s) when applicable — real, physical
          // cookies the customer is getting, even though they don't count
          // toward loyalty points (that stays tied to what was actually purchased).
          totalCookies: (promoValidation?.valid && promoFlavors.length === promoValidation.free_cookie_count)
            ? totalCookies + promoFlavors.length
            : totalCookies,
          pickupTimeLabel:  `${data.pickup_date} — ${data.time_slot}`,
          locationName:     data.location_name,
          locationAddress:  data.location_address,
        });
        if (clearCart) clearCart();
        setLoading(false);
      } else if (data.checkout_url) {
        redirectToStripeCheckout(data.checkout_url);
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

  // ── handleValidateRewardCode ────────────────────────────────────────────────
  // Live preview of the discount breakdown before checkout — doesn't spend the
  // code or create an order. Uses the same math as the final checkout call
  // (calculate_order_totals on the backend), so it can't drift from what's
  // actually charged.
  async function handleValidateRewardCode(codeOverride) {
    const code = (codeOverride ?? rewardCode).trim();
    if (!code) return;
    setValidatingReward(true);
    setRewardValidation(null);
    try {
      const response = await fetch(`${API}/rewards/validate-code?token=${token}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reward_code:    code,
          subtotal_cents: Math.round(totalPrice * 100),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setRewardValidation({ error: data.detail || "Could not validate that code." });
      } else {
        setRewardValidation(data);
      }
    } catch {
      setRewardValidation({ error: "Could not connect to the server. Please try again." });
    } finally {
      setValidatingReward(false);
    }
  }

  // ── handleValidatePromoCode ──────────────────────────────────────────────────
  // Live preview only — same idea as handleValidateRewardCode above, but the
  // backend re-runs every one of these checks again in full at final submit
  // (see /create-checkout-session), so this step can never be the only gate.
  async function handleValidatePromoCode() {
    const code = promoCode.trim();
    if (!code) return;
    setValidatingPromo(true);
    setPromoValidation(null);
    setPromoFlavors([]);
    try {
      const orderItemsForPromo = cart.map(item => ({
        bundle_name:  item.bundleName || item.name || "",
        flavor:       item.flavor || "",
        cookie_count: item.cookieCount || 0,
        price:        item.price || 0,
      }));
      const response = await fetch(`${API}/promo/validate?token=${token}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, order_items: orderItemsForPromo, free_flavors: [] }),
      });
      const data = await response.json();
      if (!response.ok) {
        setPromoValidation({ error: data.detail || "Could not validate that code." });
      } else {
        setPromoValidation(data);
      }
    } catch {
      setPromoValidation({ error: "Could not connect to the server. Please try again." });
    } finally {
      setValidatingPromo(false);
    }
  }


  // ── Pay-at-pickup confirmation screen ───────────────────────────────────────
  if (pickupConfirmation) {
    return (
      <main className="order-wrapper page-transition">
        <OrderConfirmation
          orderData={{
            name, email,
            delivery: "pickup",
            pickup_time: pickupConfirmation.pickupTimeLabel,
            totalPrice:   pickupConfirmation.subtotal,
            totalSavings: pickupConfirmation.totalSavings,
            totalCookies: pickupConfirmation.totalCookies,
          }}
          cart={pickupConfirmation.items}
          message={pickupConfirmation.message}
          orderNumber={pickupConfirmation.orderNumber}
          username={username}
          totalDue={pickupConfirmation.totalDue}
          discountApplied={pickupConfirmation.discountApplied}
          rewardCode={pickupConfirmation.rewardCode}
          locationName={pickupConfirmation.locationName}
          locationAddress={pickupConfirmation.locationAddress}
          onNewOrder={() => { setPickupConfirmation(null); navigate("/bundles"); }}
        />
      </main>
    );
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
            {/* ── Promo free cookie(s) — distinct lines, not merged into the
                  bundle above, so each is always clearly its own item ────── */}
            {promoValidation?.valid && promoFlavors.map((flavor, i) => (
              <div key={i} className="cart-item order-summary-row">
                <div style={{ textAlign: "left" }}>
                  <span style={{ color: "var(--cream)", fontWeight: 600 }}>1x {flavor}</span>
                  <br />
                  <span style={{ color: "#4caf70", fontSize: "0.85rem", fontWeight: 600 }}>{promoValidation.code} — FREE</span>
                </div>
                <span style={{ color: "#4caf70", fontWeight: 600 }}>$0.00</span>
              </div>
            ))}
            <div className="order-totals">
              <div className="order-total-row">
                <span>Total cookies</span>
                <span>{promoValidation?.valid ? totalCookies + promoFlavors.length : totalCookies}</span>
              </div>
              {totalSavings > 0 && (
                <div className="order-total-row" style={{ color: "#4caf70" }}>
                  <span>You saved</span><span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><Icon name="discount-2" size={14} /> ${totalSavings.toFixed(2)}</span>
                </div>
              )}
              {promoValidation?.valid && promoFlavors.length > 0 && (
                <div className="order-total-row" style={{ color: "#4caf70" }}>
                  <span>{promoValidation.code}</span><span>Free Cookie{promoFlavors.length > 1 ? "s" : ""}</span>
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

          {/* ── Discount codes — highlighted and placed first so it's hard to
                miss, rather than buried near the bottom of the form ───────── */}
          <div className="field-wrapper full-width promo-codes-highlight">
            <h3 className="promo-codes-heading"><Icon name="ticket" size={18} /> Have a discount code?</h3>

            {/* Reward code */}
            <div className="referral-input-section">
              <label htmlFor="rewardCode">Reward code (optional)</label>
              <p>Claimed a reward on your <Link to="/rewards">Rewards</Link> page? Enter its code here to apply it.</p>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <input id="rewardCode" type="text" placeholder="e.g. BC-A1B2C3D4"
                  style={{ flex: "1 1 200px" }}
                  value={rewardCode}
                  disabled={promoValidation?.valid}
                  onChange={e => { setRewardCode(e.target.value); setRewardValidation(null); }} />
                <button type="button" className="check-code-btn"
                  disabled={!rewardCode.trim() || validatingReward || promoValidation?.valid}
                  onClick={() => handleValidateRewardCode()}>
                  {validatingReward ? "Checking..." : "Check Code"}
                </button>
              </div>
              {savedRewardCodes.length > 0 && !promoValidation?.valid && (
                <div style={{ marginTop: "10px" }}>
                  <p style={{ color: "var(--muted)", fontSize: "0.82rem", marginBottom: "6px" }}>Your rewards:</p>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {savedRewardCodes.map(r => {
                      const applied = rewardValidation?.valid && rewardCode.trim() === r.code;
                      return (
                        <div key={r.code} style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                          <span style={{ color: "var(--cream)", fontSize: "0.9rem" }}>
                            <strong>{r.label}</strong>
                            {r.expires_at && (
                              <span style={{ color: "var(--muted)", fontSize: "0.78rem", marginLeft: "6px" }}>
                                expires {new Date(r.expires_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                              </span>
                            )}
                          </span>
                          <button type="button" className="check-code-btn"
                            disabled={applied || validatingReward}
                            onClick={() => { setRewardCode(r.code); handleValidateRewardCode(r.code); }}>
                            {applied ? "Applied" : "Apply"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {promoValidation?.valid && (
                <p style={{ color: "var(--muted)", marginTop: "8px", fontSize: "0.82rem" }}>
                  Only one promo or reward code can be used per order — remove {promoValidation.code} below to use a reward code instead.
                </p>
              )}

              {rewardValidation?.error && (
                <p style={{ color: "#e07060", marginTop: "8px", fontSize: "0.85rem" }}>
                  {rewardValidation.error}
                </p>
              )}
              {rewardValidation?.valid && (
                <div className="reward-discount-breakdown">
                  {rewardValidation.label && (
                    <p style={{ color: "var(--gold)", fontWeight: 700, marginBottom: "6px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Icon name="circle-check" size={16} /> {rewardValidation.label} applied
                    </p>
                  )}
                  <div className="reward-discount-row"><span>Subtotal</span><span>${rewardValidation.subtotal.toFixed(2)}</span></div>
                  <div className="reward-discount-row" style={{ color: "#4caf70" }}>
                    <span>Discount</span><span>-${rewardValidation.discount_applied.toFixed(2)}</span>
                  </div>
                  <div className="reward-discount-row"><span>Tax</span><span>${rewardValidation.tax.toFixed(2)}</span></div>
                  <div className="reward-discount-row reward-discount-total">
                    <span>Total due at pickup</span><span>${rewardValidation.total_due.toFixed(2)}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="discount-subsection-divider" />

            {/* Promo code (e.g. FIRSTBITE) — admin-managed, see /admin/promo-codes */}
            <div className="referral-input-section">
              <label htmlFor="promoCode">Promo code (optional)</label>
              <p>Have a promo code? Enter it below to see if your cart qualifies for a free cookie.</p>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <input id="promoCode" type="text" placeholder="e.g. FIRSTBITE"
                  style={{ flex: "1 1 200px" }}
                  value={promoCode}
                  disabled={rewardValidation?.valid}
                  onChange={e => { setPromoCode(e.target.value); setPromoValidation(null); setPromoFlavors([]); }} />
                <button type="button" className="check-code-btn"
                  disabled={!promoCode.trim() || validatingPromo || rewardValidation?.valid}
                  onClick={handleValidatePromoCode}>
                  {validatingPromo ? "Checking..." : "Check Code"}
                </button>
              </div>
              {rewardValidation?.valid && (
                <p style={{ color: "var(--muted)", marginTop: "8px", fontSize: "0.82rem" }}>
                  Only one promo or reward code can be used per order — remove your reward code above to use a promo code instead.
                </p>
              )}

              {promoValidation?.error && (
                <p style={{ color: "#e07060", marginTop: "8px", fontSize: "0.85rem" }}>
                  {promoValidation.error}
                </p>
              )}
              {promoValidation?.valid && (
                <div className="reward-discount-breakdown">
                  <p style={{ color: "var(--gold)", fontWeight: 700, marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Icon name="circle-check" size={16} /> {promoValidation.code} applied — pick your free flavor{promoValidation.free_cookie_count > 1 ? "s" : ""}
                  </p>
                  {Array.from({ length: promoValidation.free_cookie_count }).map((_, i) => (
                    <div className="field-wrapper" key={i} style={{ marginBottom: "10px" }}>
                      <label htmlFor={`promoFlavor-${i}`}>
                        Free cookie {promoValidation.free_cookie_count > 1 ? `#${i + 1} ` : ""}flavor
                      </label>
                      <select id={`promoFlavor-${i}`} value={promoFlavors[i] || ""}
                        onChange={e => {
                          const value = e.target.value;
                          setPromoFlavors(prev => {
                            const next = [...prev];
                            next[i] = value;
                            return next;
                          });
                        }}>
                        <option value="" disabled>Select a flavor from your order</option>
                        {promoValidation.eligible_flavors.map(f => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                  <div className="reward-discount-row"><span>Subtotal</span><span>${promoValidation.subtotal.toFixed(2)}</span></div>
                  <div className="reward-discount-row" style={{ color: "#4caf70" }}>
                    <span>{promoValidation.code}</span><span>Free Cookie{promoValidation.free_cookie_count > 1 ? "s" : ""}</span>
                  </div>
                  <div className="reward-discount-row"><span>Tax</span><span>${promoValidation.tax.toFixed(2)}</span></div>
                  <div className="reward-discount-row reward-discount-total">
                    <span>Total due at pickup</span><span>${promoValidation.total_due.toFixed(2)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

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
              <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <Icon name="gift" size={15} /> This is a gift
              </span>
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

          {/* ── Ordering-paused notice (no active location at all) ──────────── */}
          {(settingsLoading || locationsLoading) ? (
            <div className="field-wrapper full-width">
              <p style={{ color: "var(--muted)" }}>Loading pickup availability...</p>
            </div>
          ) : orderingPaused && (
            <div className="field-wrapper full-width">
              <p className="pickup-paused-notice" style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
                <Icon name="alert-triangle" size={16} style={{ marginTop: "2px", flexShrink: 0 }} />
                <span>Ordering is temporarily paused — no pickup location is currently available. Please check back soon!</span>
              </p>
            </div>
          )}

          {/* ── Pickup location — chosen first, since it determines which
                dates and time slots are actually offered ─────────────────── */}
          {!orderingPaused && !settingsLoading && !locationsLoading && (
            locations.length === 1 ? (
              <div className="field-wrapper full-width">
                <p className="pickup-date-readonly" style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
                  <Icon name="map-pin" size={15} style={{ marginTop: "2px", flexShrink: 0 }} />
                  <span>
                    Pickup location: <strong>{locations[0].name}</strong> — {locations[0].address}
                    {locations[0].notes && <><br /><em>{locations[0].notes}</em></>}
                  </span>
                </p>
              </div>
            ) : (
              <div className="field-wrapper full-width">
                <label htmlFor="location">Pickup Location</label>
                <select id="location" value={locationId} onChange={e => handleLocationChange(e.target.value)} required>
                  <option value="" disabled>Select a location</option>
                  {locations.map(loc => (
                    <option key={loc.id} value={loc.id}>{loc.name} — {loc.address}</option>
                  ))}
                </select>
              </div>
            )
          )}

          {/* ── Pickup date — depends on the location above; a location with
                its own dates offers only those, otherwise the shared default ── */}
          {!orderingPaused && locationId && (
            <div className="field-wrapper full-width">
              {locationDatesLoading ? (
                <p style={{ color: "var(--muted)" }}>Loading available dates...</p>
              ) : hasCustomDates ? (
                <>
                  <label htmlFor="pickupDate">Pickup Date</label>
                  <select id="pickupDate" value={locationDateId} onChange={e => handleDateChange(e.target.value)} required>
                    <option value="" disabled>Select a date</option>
                    {locationDates.map(d => (
                      <option key={d.id} value={d.id}>{d.pickup_date}</option>
                    ))}
                  </select>
                </>
              ) : effectivePickupDate ? (
                <p className="pickup-date-readonly" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="calendar" size={15} /> Ordering for pickup: <strong>{effectivePickupDate}</strong>
                </p>
              ) : (
                <p className="pickup-paused-notice" style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}>
                  <Icon name="alert-triangle" size={16} style={{ marginTop: "2px", flexShrink: 0 }} />
                  <span>No pickup date is currently available for this location. Please check back soon!</span>
                </p>
              )}
            </div>
          )}

          {/* ── Pickup time slot — depends on the date above ─────────────────── */}
          {!orderingPaused && locationId && dateResolved && (
            <div className="field-wrapper full-width">
              <label htmlFor="timeSlot">Pickup Time Slot</label>
              {effectiveSlots.length === 0 ? (
                <p style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                  No time slots are available for this date yet — please check back soon.
                </p>
              ) : (
                <select id="timeSlot" value={timeSlot} onChange={e => setTimeSlot(e.target.value)} required>
                  <option value="" disabled>Select a time slot</option>
                  {effectiveSlots.map(slot => (
                    <option key={slot.start} value={slot.start}>{slot.label}</option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* ── Pickup notice ──────────────────────────────────────────────── */}
          <div className="field-wrapper full-width">
            <p className="stripe-notice">
              After placing your order you will be contacted within 24 hours to confirm your official pickup time in the Starkville, MS area.
            </p>
          </div>

          {/* ── Referral code ──────────────────────────────────────────────── */}
          <div className="field-wrapper full-width referral-input-section">
            <label htmlFor="referralCode">Have a referral code? (optional)</label>
            <p>Enter a friend's code and you both earn 100 bonus points!</p>
            <input id="referralCode" type="text" placeholder="e.g. FriendName1234"
              value={referralCode} onChange={e => setReferralCode(e.target.value)} />
          </div>

          {/* ── Payment notice ───────────────────────────────────────────── */}
          <div className="field-wrapper full-width">
            <p className="stripe-notice stripe-notice-with-icon">
              <Icon name="cash" size={16} />
              <span>Pay at pickup — cash or card (tap, chip, or swipe) accepted when you pick up your order.</span>
            </p>
          </div>

        </div>

        {/* ── Submit button ── */}
        {cart.length === 0 ? (
          <p style={{ color: "var(--muted)", textAlign: "center" }}>
            Add some bundles to your cart before placing an order.
          </p>
        ) : (
          (() => {
            const canSubmit = allergenConfirmed && !orderingPaused && timeSlot && locationId
              && (!hasCustomDates || locationDateId) && !loading
              && (!promoValidation?.valid || promoFlavors.length === promoValidation.free_cookie_count);
            return (
              <button
                type="submit"
                disabled={!canSubmit}
                style={{
                  opacity:  canSubmit ? 1 : 0.45,
                  cursor:   canSubmit ? "pointer" : "not-allowed",
                }}
              >
                {loading ? "Placing order..." : "Place Order"}
              </button>
            );
          })()
        )}
      </form>
    </main>
  );
}

export default Order;
