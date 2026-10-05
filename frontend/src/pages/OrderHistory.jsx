import { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import StatusBadge from "../components/StatusBadge";
import OrderSkeleton from "../components/OrderSkeleton";
import Icon from "../components/Icon";
import { isSpookyFourPackLine, parseFlavorString } from "../spookyLineup";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function OrderHistory({ token, addToCart, showToast }) {
  const navigate = useNavigate();
  const [orders, setOrders]               = useState([]);
  const [loading, setLoading]             = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  // Which order is pending a cancel confirmation dialog
  const [cancelPending, setCancelPending] = useState(null);

  useEffect(() => { document.title = "Bob's Cookies | Order History"; }, []);

  // ── Fetch orders ───────────────────────────────────────────────────────────
  // Wrapped in useCallback so the auto-refresh interval can call it too
  const fetchOrders = useCallback(() => {
    fetch(`${API}/orders/me?token=${token}`)
      .then(res => res.json())
      .then(data => {
        setOrders(Array.isArray(data) ? data : []);
        setLoading(false);
        setLastRefreshed(new Date().toLocaleTimeString());
      })
      .catch(() => setLoading(false));
  }, [token]);

  // Fetch on mount
  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // ── Auto-refresh every 30 seconds ─────────────────────────────────────────
  // Allows customers to see status updates without manually reloading the page
  useEffect(() => {
    const interval = setInterval(fetchOrders, 30000);
    return () => clearInterval(interval); // clear on unmount
  }, [fetchOrders]);

  // ── Status label helper ────────────────────────────────────────────────────
  function statusMessage(status) {
    if (status === "Pending")   return "We have received your order and will reach out within 24 hours to arrange pickup!";
    if (status === "Contacted") return "We've reached out to arrange your pickup!";
    if (status === "Baking")    return "Your cookies are in the oven right now!";
    if (status === "Ready")     return "Your order is ready for pickup!";
    if (status === "Completed") return "Enjoy your cookies!";
    if (status === "Delivered") return "Enjoy your cookies!";
    if (status === "Cancelled") return "This order has been cancelled.";
    return "";
  }

  // ── Cancel order ──────────────────────────────────────────────────────────
  function isEligibleToCancel(order) {
    if (order.cancelled || order.status === "Cancelled") return false;
    if (!["Pending", "pending"].includes(order.status))  return false;
    if (!order.created_at) return false;
    const placed = new Date(order.created_at);
    return (Date.now() - placed.getTime()) < 60 * 60 * 1000; // within 1 hour
  }

  function handleCancelConfirm(order) {
    fetch(`${API}/orders/${order.id}/cancel?token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(() => { setCancelPending(null); fetchOrders(); });
  }

  // ── Reorder ────────────────────────────────────────────────────────────────
  // Re-adds each bundle from a past order back into the cart, then sends the
  // customer to /cart to review before checking out.
  function handleReorder(order) {
    order.items.forEach(item => {
      addToCart({
        bundleName:  item.bundle_name,
        bundleQty:   1,
        cookieCount: item.cookie_count || 0,
        flavor:      item.flavor || "",
        price:       item.price,
        savings:     0,
      });
    });
    if (showToast) showToast("Order added to your cart! 🍪");
    navigate("/cart");
  }

  return (
    <main className="order-wrapper">
      {/* .order-wrapper lays its direct children out in a row by default, so
          everything below is grouped into one column so the title, toolbar,
          and order list stack vertically the way they're meant to. */}
      <div className="order-history-page">
      <h1>Order History</h1>

      {/* ── Refresh controls ── */}
      <div className="order-history-toolbar">
        <button className="refresh-btn" onClick={fetchOrders}>
          Refresh Status
        </button>
        {lastRefreshed && (
          <span className="refresh-time">Last updated at {lastRefreshed}</span>
        )}
      </div>

      {loading ? (
        /* ── Skeleton: 3 order card placeholders ── */
        <div className="order-history-list">
          {[...Array(3)].map((_, i) => <OrderSkeleton key={i} />)}
        </div>

      ) : orders.length === 0 ? (
        <div className="order-history-empty">
          <p className="order-history-empty-title">No orders have been placed yet.</p>
          <p className="order-history-empty-sub">Your delicious cookies are just an order away 🍪</p>
          <Link to="/order" className="cotm-order-btn order-history-empty-btn">Order Now</Link>
        </div>

      ) : (
        <div className="order-history-list">
          {orders.map((order, index) => (
            <div key={order.id || index} className={`order-history-card ${order.cancelled ? "order-card-cancelled" : ""}`}>

              {/* ── Card header: order number + status badge ── */}
              <div className="order-history-header">
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {order.order_number && (
                    <span className="order-number-label">#{order.order_number}</span>
                  )}
                  {!order.order_number && (
                    <span className="order-history-id">Order #{order.id}</span>
                  )}
                  {/* Gift ribbon badge */}
                  {order.is_gift && (
                    <span className="order-gift-badge" title={`Gift for ${order.gift_recipient || "someone special"}`} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      <Icon name="gift" size={13} /> Gift
                    </span>
                  )}
                </div>
                <StatusBadge status={order.cancelled ? "Cancelled" : (order.status || "Pending")} />
              </div>

              {/* Human-readable status message */}
              <p className="order-status-msg">
                {statusMessage(order.cancelled ? "Cancelled" : (order.status || "Pending"))}
              </p>

              {/* Cancellation time if cancelled */}
              {order.cancelled && order.cancelled_at && (
                <p style={{ color: "var(--muted)", fontSize: "0.8rem", textAlign: "left" }}>
                  Cancelled at {new Date(order.cancelled_at).toLocaleString()}
                </p>
              )}

              {/* Bundle line items */}
              {order.items && order.items.length > 0 ? (
                <div className="order-history-items">
                  {order.items.map((item, i) => {
                    if (isSpookyFourPackLine(item.bundle_name)) {
                      const parsed = parseFlavorString(item.flavor);
                      const packs  = parsed[0]?.count || 1;
                      return (
                        <div key={i} className="order-history-item-row" style={{ flexDirection: "column", alignItems: "flex-start" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                            <span>{item.bundle_name} ×{packs}</span>
                            <span style={{ color: "var(--gold)" }}>${item.price.toFixed(2)}</span>
                          </div>
                          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Includes per pack:</span>
                          <ul style={{ margin: "2px 0", paddingLeft: "18px", color: "var(--muted)", fontSize: "0.85rem" }}>
                            {parsed.map(p => <li key={p.name}>{p.name} ×{p.count / packs}</li>)}
                          </ul>
                          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                            Total seasonal cookies: {item.cookie_count}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div key={i} className="order-history-item-row">
                        <span>{item.bundle_name}</span>
                        <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>{item.flavor}</span>
                        <span style={{ color: "var(--gold)" }}>${item.price.toFixed(2)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Fallback for legacy orders that predate the bundle system */
                <div className="order-history-items">
                  <div className="order-history-item-row">
                    <span>{order.cookie}</span>
                    <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                      Qty: {order.quanity}
                    </span>
                  </div>
                </div>
              )}

              {/* Fulfillment details */}
              <div className="order-history-meta">
                <span>
                  {order.delivery === "delivery" ? "Delivery" : "Pickup"}
                  {order.pickup_time ? ` · ${order.pickup_time}` : ""}
                </span>
              </div>

              {/* Date placed, total paid, pickup lifecycle, points earned */}
              <div className="order-history-meta" style={{ flexDirection: "column", alignItems: "flex-start", gap: "4px" }}>
                {order.created_at && (
                  <span style={{ color: "var(--muted)", fontSize: "0.82rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="clock" size={12} /> Placed {new Date(order.created_at).toLocaleString(undefined, {
                      dateStyle: "medium", timeStyle: "short",
                    })}
                  </span>
                )}
                {typeof order.total_paid === "number" && (
                  <span style={{ color: "var(--gold)", fontSize: "0.85rem", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="cash" size={14} /> Total: ${order.total_paid.toFixed(2)}
                  </span>
                )}
                {!order.cancelled && (
                  <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>
                    Pickup:{" "}
                    {order.pickup_status === "picked_up" ? "Picked Up"
                      : order.pickup_status === "confirmed" ? "Confirmed"
                      : "Pending confirmation"}
                  </span>
                )}
                {order.points_awarded ? (
                  <span style={{ color: "#22c55e", fontSize: "0.82rem", fontWeight: 600 }}>
                    ⭐ {order.points_earned} points earned
                  </span>
                ) : !order.cancelled && (
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem", fontStyle: "italic" }}>
                    Points are earned once this order is picked up
                  </span>
                )}
              </div>

              {/* ── Reorder button (only when we have bundle data to replay) ── */}
              {order.items && order.items.length > 0 && (
                <div style={{ marginTop: "8px" }}>
                  <button className="refresh-btn" onClick={() => handleReorder(order)}>
                    Reorder
                  </button>
                </div>
              )}

              {/* ── Cancel button (only for eligible orders) ── */}
              {isEligibleToCancel(order) && (
                <div style={{ marginTop: "8px" }}>
                  {cancelPending === order.id ? (
                    <div className="cancel-confirm-dialog">
                      <p className="cancel-confirm-text">
                        Are you sure you want to cancel order {order.order_number || `#${order.id}`}?
                        Your reward points will be restored.
                      </p>
                      <div style={{ display: "flex", gap: "10px" }}>
                        <button className="cancel-confirm-yes" onClick={() => handleCancelConfirm(order)}>
                          Yes, Cancel Order
                        </button>
                        <button className="cancel-confirm-no" onClick={() => setCancelPending(null)}>
                          Keep Order
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button className="cancel-order-btn" onClick={() => setCancelPending(order.id)}>
                      Cancel Order
                    </button>
                  )}
                </div>
              )}

            </div>
          ))}
        </div>
      )}
      </div>
    </main>
  );
}

export default OrderHistory;
