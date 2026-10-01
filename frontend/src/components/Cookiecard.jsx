import { useState } from "react";
import CookieImage from "./CookieImage";
import Icon from "./Icon";

// CookieCard — displays a single cookie flavor as a flippable card.
// Clicking anywhere on the card flips it to reveal the full description and allergens.
// "Order Now" is a fast-path quick-add (see onOrderNow) — customers can still order
// through the full bundle builder on the Bundles page.

function CookieCard({ name, price, description, instock, allergens, image, onOrderNow, orderNowDisabled, isMostPopular }) {

  // tracks whether the card is flipped or not
  const [flipped, setFlipped] = useState(false);

  return (
    // clicking anywhere on the card toggles the flip
    <div className="card-wrapper" onClick={() => setFlipped(!flipped)}>

      {/* card-inner holds both sides and rotates */}
      <div className={`card-inner ${flipped ? "flipped" : ""}`}>

        {/* ── FRONT OF CARD — shows image and name ── */}
        <div className="card-front">
          {/* Auto-tagged from real order data once it clears a minimum order
              count (see /cookies/most-popular) — not a manual admin toggle */}
          {isMostPopular && (
            <span className="card-popular-badge" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Icon name="flame" size={13} /> Most Popular
            </span>
          )}
          {/* cookie photo — fixed height so it doesn't grow to fill the card
              and push the name/button out of view */}
          <CookieImage
            src={image} name={name} width={400} height={300}
            style={{ height: "200px", flexShrink: 0 }}
          />
          {/* cookie name */}
          <h2 style={{ margin: 0 }}>{name}</h2>
          {/* availability status */}
          {!instock && (
            <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>Currently unavailable</span>
          )}
          {/* Quick-add: skips the flavor builder, drops a default bundle of this
              flavor straight into the cart and takes the customer to checkout. */}
          {instock && onOrderNow && (
            <button
              className="bundle-add-btn card-order-now-btn"
              onClick={(e) => { e.stopPropagation(); onOrderNow(); }}
              disabled={orderNowDisabled}
              style={{ opacity: orderNowDisabled ? 0.45 : 1, cursor: orderNowDisabled ? "not-allowed" : "pointer" }}
            >
              Order Now
            </button>
          )}
        </div>

        {/* ── BACK OF CARD — shows full details only, no purchase action ── */}
        {/* Customers order via the bundle selector on the Bundles page */}
        <div className="card-back">
          <h2>{name}</h2>
          <p>{description}</p>
          <hr />
          {/* only shows allergens if they exist */}
          {allergens && (
            <p className="allergens" style={{ display: "flex", alignItems: "center", gap: "5px" }}>
              <Icon name="alert-triangle" size={14} /> Contains: {allergens}
            </p>
          )}

          <div className="card-bottom">
            {/* Pop-up event price for reference */}
            {price && (
              <span className="price" style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                Pop-up: ${price.toFixed(2)} each
              </span>
            )}
            <span style={{ color: "var(--gold)", fontSize: "0.8rem" }}>
              {instock ? "Available in bundles below ↓" : "Currently unavailable"}
            </span>
          </div>
        </div>

      </div>
    </div>
  );
}

export default CookieCard;
