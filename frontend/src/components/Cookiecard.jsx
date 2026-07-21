import { useState } from "react";
import CookieImage from "./CookieImage";

// CookieCard — displays a single cookie flavor as a flippable card.
// Clicking anywhere on the card flips it to reveal the full description and allergens.
// No add-to-cart button — customers order through the bundle system on the menu page.

function CookieCard({ name, price, description, instock, allergens, image }) {

  // tracks whether the card is flipped or not
  const [flipped, setFlipped] = useState(false);

  return (
    // clicking anywhere on the card toggles the flip
    <div className="card-wrapper" onClick={() => setFlipped(!flipped)}>

      {/* card-inner holds both sides and rotates */}
      <div className={`card-inner ${flipped ? "flipped" : ""}`}>

        {/* ── FRONT OF CARD — shows image and name ── */}
        <div className="card-front">
          {/* cookie photo */}
          <CookieImage src={image} name={name} width={400} height={300} />
          {/* cookie name */}
          <h2>{name}</h2>
          {/* availability status */}
          {!instock && (
            <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>Currently unavailable</span>
          )}
        </div>

        {/* ── BACK OF CARD — shows full details only, no purchase action ── */}
        {/* Customers order via the bundle selector on the Bundles page */}
        <div className="card-back">
          <h2>{name}</h2>
          <p>{description}</p>
          <hr />
          {/* only shows allergens if they exist */}
          {allergens && <p className="allergens">⚠️ Contains: {allergens}</p>}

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
