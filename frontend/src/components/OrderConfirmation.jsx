// OrderConfirmation — shown after a successful bundle order is placed.
// Displays a full receipt of the bundle items, fulfillment details,
// and social share buttons so the customer can spread the word.

import { useState } from "react";
import Icon from "./Icon";
import { isSpookyFourPackLine } from "../spookyLineup";

function OrderConfirmation({
  orderData, cart, message, orderNumber, onNewOrder, username, referralMsg,
  // Pay-at-pickup discount/total breakdown — optional, only present when a
  // reward code was applied (or always, for the pay-at-pickup flow, since
  // total due there includes tax and can differ from the raw cart total).
  totalDue, discountApplied, rewardCode,
  // Selected pickup/delivery location — present for pay-at-pickup orders.
  locationName, locationAddress,
}) {

  // ── Totals ──────────────────────────────────────────────────────────────────
  // Pull from orderData if the page was loaded fresh, otherwise recalculate
  const totalPrice   = orderData.totalPrice   ?? cart.reduce((s, i) => s + i.price, 0);
  const totalSavings = orderData.totalSavings ?? cart.reduce((s, i) => s + (i.savings || 0), 0);
  const totalCookies = orderData.totalCookies ?? cart.reduce((s, i) => s + (i.cookieCount || 0), 0);

  const eta = orderData.delivery === "delivery"
    ? "45 to 60 minutes"
    : `Ready during your ${orderData.pickup_time || "chosen pickup window"}`;


  // ── Social Share ─────────────────────────────────────────────────────────────
  const referralLink = `https://bobscookies.com/register?ref=${username || "friend"}`;
  const shareText    = `I just ordered from Bob's Cookies! 🍪 Use my link for a discount: ${referralLink}`;

  const [linkCopied, setLinkCopied] = useState(false);

  function shareOnTwitter() {
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`,
      "_blank", "noopener,noreferrer"
    );
  }

  function shareOnFacebook() {
    window.open(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(referralLink)}&quote=${encodeURIComponent(shareText)}`,
      "_blank", "noopener,noreferrer"
    );
  }

  function copyLink() {
    navigator.clipboard.writeText(referralLink).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    });
  }


  return (
    <div className="order-confirmation">
      {/* Success icon */}
      <span className="confirm-icon"><Icon name="circle-check-filled" size={44} style={{ color: "#22c55e" }} /></span>

      <h2>Order Confirmed!</h2>
      {/* Show the unique order number prominently */}
      {orderNumber && (
        <p style={{ color: "var(--gold)", fontFamily: "var(--font-display)", fontSize: "1.3rem", marginTop: "6px", fontWeight: 700 }}>
          Order {orderNumber}
        </p>
      )}
      <p style={{ color: "var(--muted)", marginTop: "8px" }}>
        {message || "Thank you! Your cookies are on their way!"}
      </p>

      {/* ── Bundle Summary ────────────────────────────────────────────────── */}
      <div className="confirm-summary">
        <h3>Order Summary</h3>

        {/* Contact info */}
        <div className="confirm-row">
          <span>Name</span>
          <span>{orderData.name || "N/A"}</span>
        </div>
        <div className="confirm-row">
          <span>Email</span>
          <span>{orderData.email || "N/A"}</span>
        </div>

        {/* Bundle line items — one row per cart item. A promo code's free
            cookie(s), if applied, are their own distinct rows, never merged
            into the bundle they came from. */}
        {cart.length > 0 && cart.map((item, i) => (
          item.isPromoFree ? (
            <div key={i} className="confirm-row">
              <span>1x {item.flavor}</span>
              <div style={{ textAlign: "right" }}>
                <span style={{ display: "block", color: "#4caf70" }}>$0.00</span>
                <span style={{ color: "#4caf70", fontSize: "0.8rem", fontWeight: 600 }}>
                  {item.promoCode} — FREE
                </span>
              </div>
            </div>
          ) : (
            <div key={i} className="confirm-row" style={{ flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" }}>
              <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                <span>{item.bundleName || item.name}</span>
                <div style={{ textAlign: "right" }}>
                  <span style={{ display: "block" }}>${item.price.toFixed(2)}</span>
                  {!isSpookyFourPackLine(item.bundleName) && (
                    <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>
                      {item.flavor}
                    </span>
                  )}
                </div>
              </div>
              {isSpookyFourPackLine(item.bundleName) && item.flavors && (
                <div className="spooky-four-pack-cart-breakdown">
                  <span className="spooky-four-pack-cart-label">Includes per pack:</span>
                  <ul>
                    {Object.entries(item.flavors).map(([name, total]) => (
                      <li key={name}>{name} ×{total / (item.bundleQty || 1)}</li>
                    ))}
                  </ul>
                  <span className="spooky-four-pack-cart-total">
                    Total seasonal cookies: {item.cookieCount}
                  </span>
                </div>
              )}
            </div>
          )
        ))}

        {/* Total cookies */}
        <div className="confirm-row">
          <span>Total cookies</span>
          <span>{totalCookies}</span>
        </div>

        {/* Order total — styled gold via .confirm-row:last-child */}
        <div className="confirm-row">
          <span>Order total</span>
          <span>${totalPrice.toFixed(2)}</span>
        </div>
      </div>

      {/* ── Savings celebration ───────────────────────────────────────────── */}
      {totalSavings > 0 && (
        <div className="confirm-eta" style={{ background: "rgba(52,168,83,0.1)", borderColor: "rgba(52,168,83,0.3)", display: "flex", alignItems: "center", gap: "6px" }}>
          <Icon name="discount-2" size={16} /> You saved <strong>${totalSavings.toFixed(2)}</strong> by ordering in bundles!
        </div>
      )}

      {/* ── Total due at pickup (pay-at-pickup — includes tax + any reward discount) ── */}
      {typeof totalDue === "number" && (
        <div className="confirm-eta" style={{ background: "rgba(201,150,58,0.1)", borderColor: "rgba(201,150,58,0.35)", display: "flex", alignItems: "center", gap: "6px" }}>
          <Icon name="cash" size={16} /> <strong>Total due at pickup: ${totalDue.toFixed(2)}</strong>
          {discountApplied > 0 && (
            <> (includes ${discountApplied.toFixed(2)} reward discount{rewardCode ? ` — code ${rewardCode}` : ""})</>
          )}
        </div>
      )}

      {/* ── Referral code result ──────────────────────────────────────────── */}
      {referralMsg && (
        <div className="confirm-eta" style={{ marginTop: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
          <Icon name="gift" size={15} /> {referralMsg}
        </div>
      )}

      {/* ── Pickup location ──────────────────────────────────────────────── */}
      {locationName && (
        <div className="confirm-eta" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Icon name="map-pin" size={15} /> <strong>Pickup location:</strong> {locationName}
          {locationAddress && ` — ${locationAddress}`}
        </div>
      )}

      {/* ── Estimated time ────────────────────────────────────────────────── */}
      <div className="confirm-eta">
        ⏱️ &nbsp;<strong>Estimated time:</strong> {eta}
      </div>

      {/* ── Contact info ──────────────────────────────────────────────────── */}
      <p className="confirm-contact">
        Questions? Reach us at <strong style={{ color: "var(--gold)" }}>hello@bobscookies.com</strong><br />
        or call <strong style={{ color: "var(--gold)" }}>(555) 123-4567</strong><br />
        We will send updates to <strong style={{ color: "var(--gold)" }}>{orderData.email}</strong>
      </p>

      {/* ── Share on social media ─────────────────────────────────────────── */}
      <div className="share-section">
        <h3>Share the love 🍪</h3>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginBottom: "14px", textAlign: "center" }}>
          Let your friends know and they get a discount on their first order!
        </p>
        <div className="share-buttons">
          <button className="share-btn share-btn-twitter" onClick={shareOnTwitter}>
            𝕏 Share on Twitter
          </button>
          <button className="share-btn share-btn-facebook" onClick={shareOnFacebook}>
            f Share on Facebook
          </button>
          <button className="share-btn share-btn-copy" onClick={copyLink} style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
            {linkCopied ? "Copied!" : (<><Icon name="link" size={14} /> Copy Link</>)}
          </button>
        </div>
      </div>

      {/* Place another order */}
      <button className="confirm-back-btn" onClick={onNewOrder}>
        Place Another Order
      </button>
    </div>
  );
}

export default OrderConfirmation;
