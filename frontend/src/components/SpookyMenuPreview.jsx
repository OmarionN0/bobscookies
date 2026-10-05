import { SPOOKY_FLAVORS } from "../spookyLineup";

// SpookyMenuPreview — the Menu page's seasonal section, shown above the
// permanent flavor grid while the Spooky Lineup campaign is active (see
// spookyLineup.js for the on/off switch and the shared flavor data this
// consumes — same four flavors/photos as the homepage takeover).
//
// Deliberately NOT a repeat of the homepage's cinematic presentation — this
// is the "shopping" read: compact product cards, no atmosphere/glow.
//
// Ordering: each flavor is matched by NAME against `cookies` (the Menu
// page's live /cookies data) — the backend/database stays the one source of
// truth for price and stock, nothing here duplicates it. Three states per
// card, same as any other product once it exists:
//   - no match in `cookies` yet        → "Coming to the Menu" (not orderable)
//   - match found, in stock            → real price + working Order Now
//   - match found, out of stock        → "Sold Out", Order Now disabled —
//     the card stays visible either way, never removed, so customers can
//     still see it's part of the four-flavor lineup.
function FlavorCard({ flavor, product, onOrderNow, orderNowDisabled }) {
  const soldOut = product && !product.instock;
  const orderable = product && product.instock;
  // Once a real product row exists, its live image_square/image field wins —
  // the same fields the Admin Panel's photo upload/crop tool already edits
  // for every other flavor, so a seasonal thumbnail can be swapped there
  // directly. Falls back to the static seasonal photo until then.
  const image = product?.image_square || product?.image || flavor.image;

  return (
    <div className="spooky-menu-card" style={{ "--accent": flavor.accent }}>
      <div className="spooky-menu-card-image">
        <img src={image} alt={flavor.alt} loading="lazy" width="240" height="240" />
      </div>
      <h3 className="spooky-menu-card-name">{flavor.name}</h3>
      <p className="spooky-menu-card-desc">{flavor.description}</p>

      {!product && (
        <span className="spooky-menu-card-status">Coming to the Menu</span>
      )}

      {soldOut && (
        <span className="spooky-menu-card-status spooky-menu-card-soldout">Sold Out</span>
      )}

      {orderable && (
        <>
          <span className="spooky-menu-card-price">${product.price.toFixed(2)}</span>
          <button
            className="bundle-add-btn card-order-now-btn"
            onClick={() => onOrderNow?.(product)}
            disabled={orderNowDisabled}
          >
            Order Now
          </button>
        </>
      )}
    </div>
  );
}

function SpookyMenuPreview({ cookies = [], onOrderNow, orderNowDisabled }) {
  return (
    <section id="spooky-lineup" className="spooky-menu-preview" aria-labelledby="spooky-menu-heading">
      <div className="spooky-menu-header">
        <span className="spooky-menu-eyebrow">Bob's Cookies</span>
        <div className="spooky-menu-title-row">
          <h2 id="spooky-menu-heading" className="spooky-menu-heading">The Spooky Lineup</h2>
          <span className="spooky-menu-badge">Limited Time</span>
        </div>
      </div>

      <div className="spooky-menu-grid">
        {SPOOKY_FLAVORS.map(flavor => {
          const product = cookies.find(c => c.name === flavor.name) || null;
          return (
            <FlavorCard
              key={flavor.key}
              flavor={flavor}
              product={product}
              onOrderNow={onOrderNow}
              orderNowDisabled={orderNowDisabled}
            />
          );
        })}
      </div>
    </section>
  );
}

export default SpookyMenuPreview;
