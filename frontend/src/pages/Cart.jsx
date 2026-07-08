import { useEffect } from "react";
import { Link } from "react-router-dom";

// Cart — shows every bundle the customer has added.
// Enforces the minimum 4-cookie rule before allowing checkout.
// Displays a savings summary when any bundle has a savings amount.

function Cart({ cart, removeFromCart }) {
  useEffect(() => { document.title = "Bob's Cookies | Your Cart"; }, []);

  // ── Totals ─────────────────────────────────────────────────────────────────
  const totalPrice   = cart.reduce((sum, item) => sum + item.price, 0);
  const totalSavings = cart.reduce((sum, item) => sum + (item.savings || 0), 0);
  const totalCookies = cart.reduce((sum, item) => sum + (item.cookieCount || 0), 0);

  // Minimum 4 cookies required to proceed to checkout
  const meetsMinimum = totalCookies >= 4;

  // ── Category label helper ──────────────────────────────────────────────────
  function categoryLabel(category) {
    if (category === "everyday") return "Everyday Box";
    if (category === "sampler")  return "Sampler Box";
    if (category === "party")    return "Party Pack";
    if (category === "custom")   return "Custom Box";
    return "Bundle";
  }

  return (
    <main className="cart-page">
      <h1>Your Cart</h1>
      <p>Here is what you have in your cart</p>

      {cart.length === 0 ? (
        /* ── Empty state ── */
        <div className="cart-empty-state">
          <p className="cart-empty-text">
            Your cart is empty! Go add some cookies 🍪
          </p>
          <Link to="/bundles">
            <button className="cotm-order-btn" style={{ width: "auto", display: "inline-block", marginTop: "20px" }}>
              Browse Bundles 🍪
            </button>
          </Link>
        </div>

      ) : (
        <>
          {/* ── Bundle line items ─────────────────────────────────────────── */}
          {cart.map((item, index) => {
            const bqty = item.bundleQty && item.bundleQty > 1 ? item.bundleQty : null;
            return (
              <div key={index} className="cart-item bundle-cart-item">

                {/* Left: bundle details */}
                <div className="bundle-cart-details">
                  <span className="bundle-cart-name">
                    {bqty ? `${bqty}x ` : ""}{item.bundleName || item.name}
                  </span>
                  <span className="bundle-cart-meta">
                    {categoryLabel(item.category)} &bull; {item.cookieCount} cookies
                  </span>
                  {item.flavor && (
                    <span className="bundle-cart-flavor">{item.flavor}</span>
                  )}
                  {(item.savings || 0) > 0 && (
                    <span className="bundle-cart-savings">
                      You saved ${item.savings.toFixed(2)} on this box!
                    </span>
                  )}
                </div>

                {/* Right: price and remove button */}
                <div className="bundle-cart-right">
                  <span className="bundle-cart-price">${item.price.toFixed(2)}</span>
                  <button className="cart-remove-btn" onClick={() => removeFromCart(index)}>
                    Remove
                  </button>
                </div>

              </div>
            );
          })}

          {/* ── Cart summary ── */}
          <div className="cart-summary">
            <div className="cart-summary-row">
              <span>Total cookies</span>
              <span>{totalCookies}</span>
            </div>
            {totalSavings > 0 && (
              <div className="cart-summary-row cart-savings-row">
                <span>You saved</span>
                <span className="cart-savings-amount">
                  ${totalSavings.toFixed(2)} 🎉
                </span>
              </div>
            )}
            <div className="cart-summary-row">
              <span>Order total</span>
              <span className="cart-total-amount">${totalPrice.toFixed(2)}</span>
            </div>
          </div>

          {/* ── Minimum order gate ── */}
          {!meetsMinimum ? (
            <div className="cart-minimum-warning">
              <p>
                Minimum order is 4 cookies. Your cart currently has {totalCookies}.
                Add more to proceed.
              </p>
              <Link to="/bundles">
                <button style={{ marginTop: "12px" }}>Add More Cookies</button>
              </Link>
            </div>
          ) : (
            <Link to="/order">
              <button className="proceed-btn">Proceed to Order 🍪</button>
            </Link>
          )}
        </>
      )}
    </main>
  );
}

export default Cart;
