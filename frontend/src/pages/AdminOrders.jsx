// AdminOrders.jsx — the default /admin landing page. Order list + the
// pay-at-pickup lifecycle (pending -> confirmed -> picked_up), which is
// where rewards points get awarded (see PATCH /admin/orders/{id}/status
// "picked_up" branch in main.py — points_awarded guards against double-award).

import { useState, useEffect } from "react";
import StatusBadge from "../components/StatusBadge";
import Icon from "../components/Icon";
import { isSpookyFourPackLine, parseFlavorString } from "../spookyLineup";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminOrders({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Orders"; }, []);

  const [orders, setOrders]     = useState([]);
  const [adminMsg, setAdminMsg] = useState("");

  // ── Orders list sort/filter ─────────────────────────────────────────────────
  const [orderSort, setOrderSort]             = useState("newest"); // "newest" | "oldest"
  const [orderDateFilter, setOrderDateFilter] = useState(""); // "YYYY-MM-DD" or ""

  // ── Pickup lifecycle (pay-at-pickup + pickup date/time confirmation) ───────
  // orderId currently showing the "set official pickup time" picker, and the
  // datetime-local input value for it.
  const [confirmingPickup, setConfirmingPickup]     = useState(null);
  const [officialPickupInput, setOfficialPickupInput] = useState("");

  useEffect(() => { fetchOrders(); }, []);

  function fetchOrders() {
    fetch(`${API}/admin/orders?token=${token}`)
      .then(r => r.json()).then(d => setOrders(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load orders. Check your connection and try refreshing."));
  }

  // ── Order management ───────────────────────────────────────────────────────
  function handleUpdateStatus(orderId, newStatus) {
    fetch(`${API}/admin/orders/${orderId}/status?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast("Order status updated!");
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    })
      .catch(() => setAdminMsg("Could not update the order status. Please try again."));
  }

  // ── Pickup lifecycle: pending -> confirmed -> picked_up ────────────────────
  // Separate from handleUpdateStatus above, which manages the bakery workflow
  // field. "confirmed" requires an official pickup datetime and triggers the
  // customer confirmation email; "picked_up" awards points / spends any
  // reward code / folds total_due into total_amount (all handled backend-side).
  function handlePickupStatusUpdate(orderId, newStatus, officialPickupDatetime = null) {
    const body = { status: newStatus };
    if (officialPickupDatetime) {
      // datetime-local inputs omit seconds — pad so the backend's
      // datetime.fromisoformat() has a fully-formed string to parse.
      body.official_pickup_datetime = officialPickupDatetime.length === 16
        ? `${officialPickupDatetime}:00` : officialPickupDatetime;
    }
    fetch(`${API}/admin/orders/${orderId}/status?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(
        newStatus === "confirmed" ? "Pickup confirmed — customer notified by email!" :
        newStatus === "picked_up" ? "Order marked as picked up!" :
        "Pickup status updated!"
      );
      setConfirmingPickup(null);
      setOfficialPickupInput("");
      fetchOrders();
    })
      .catch(() => setAdminMsg("Could not update pickup status. Please try again."));
  }

  return (
    <main className="order-wrapper">
      {/* .order-wrapper lays its direct children out in a row by default
          (same note as OrderHistory.jsx / Rewards.jsx / Profile.jsx) —
          grouping the heading and content into one child keeps them
          stacked instead of side-by-side, which previously squeezed
          "Orders" into the gap between the admin sidebar and this content
          panel. admin-orders-content also widens past .order-form's
          default 820px — these order cards benefit from more room. */}
      <div className="admin-orders-page">
      <h1 style={{ margin: 0 }}>Orders</h1>
      <div className="order-form admin-orders-content">

        <h2 style={{ color: "var(--gold)", marginTop: "0" }}>All Orders</h2>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", marginBottom: "16px" }}>
          <label style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Sort:</label>
          <select className="status-select" value={orderSort} onChange={e => setOrderSort(e.target.value)}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <label style={{ color: "var(--muted)", fontSize: "0.85rem" }}>Placed on:</label>
          <input type="date" className="admin-datetime-input" value={orderDateFilter}
            onChange={e => setOrderDateFilter(e.target.value)} />
          {orderDateFilter && (
            <button className="admin-action-btn" onClick={() => setOrderDateFilter("")}>Clear</button>
          )}
        </div>
        {(() => {
          const filtered = orders
            .filter(o => !orderDateFilter || (o.created_at || "").slice(0, 10) === orderDateFilter)
            .sort((a, b) => {
              const diff = new Date(a.created_at || 0) - new Date(b.created_at || 0);
              return orderSort === "newest" ? -diff : diff;
            });
          if (filtered.length === 0) {
            return <p>{orders.length === 0 ? "No orders yet!" : "No orders match this filter."}</p>;
          }
          return filtered.map(order => (
            <div key={order.id} className="cart-item admin-order-row">
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                {/* Order number prominently displayed */}
                <span style={{ color: "var(--gold)", fontFamily: "var(--font-display)", fontWeight: 700 }}>
                  {order.order_number || `#${order.id}`}
                  {order.cancelled && <span style={{ color: "#e07060", marginLeft: "8px", fontSize: "0.75rem" }}>CANCELLED</span>}
                  {order.is_gift && <span style={{ marginLeft: "8px", fontSize: "0.82rem", display: "inline-flex", alignItems: "center", gap: "4px" }}><Icon name="gift" size={13} /> Gift{order.gift_recipient ? ` for ${order.gift_recipient}` : ""}</span>}
                </span>
                {order.is_gift && order.gift_message && (
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem", fontStyle: "italic", display: "block", marginTop: "2px" }}>
                    "{order.gift_message}"
                  </span>
                )}
                <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                  {order.username} · {order.delivery || "pickup"}
                  {order.pickup_time ? ` (${order.pickup_time})` : ""}
                </span>
                <span style={{ color: "var(--muted)", fontSize: "0.82rem", display: "inline-flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
                  <Icon name="mail" size={13} /> {order.email || "—"}
                  {order.phonenumber ? <> · <Icon name="phone" size={13} /> {order.phonenumber}</> : ""}
                </span>
                {order.created_at && (
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="clock" size={12} /> Placed {new Date(order.created_at).toLocaleString(undefined, {
                      dateStyle: "medium", timeStyle: "short",
                    })}
                  </span>
                )}
                <span style={{ color: "var(--muted)", fontSize: "0.82rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Icon name={order.payment_method === "pay_at_pickup" ? "cash" : "credit-card"} size={13} />
                  {order.payment_method === "pay_at_pickup" ? "Pay at pickup" : "Paid online"}
                  {order.pickup_date && ` · Booked ${order.pickup_date}`}
                  {order.pickup_time_window && ` (${order.pickup_time_window})`}
                </span>
                <span style={{ color: "var(--muted)", fontSize: "0.82rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                  <Icon name="map-pin" size={13} />
                  {order.location ? `${order.location.name} — ${order.location.address}` : "No location on file"}
                </span>
                {order.official_pickup_datetime && (
                  <span style={{ color: "var(--gold)", fontSize: "0.82rem", fontWeight: 600, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="circle-check" size={14} /> Official pickup: {new Date(order.official_pickup_datetime).toLocaleString(undefined, {
                      dateStyle: "medium", timeStyle: "short",
                    })}
                  </span>
                )}
                {/* Charge THIS amount on Square — total_due already has any reward discount + tax applied */}
                {typeof order.total_due === "number" && (
                  <span style={{ color: "var(--gold)", fontSize: "0.88rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="cash" size={14} /> Charge on Square: ${order.total_due.toFixed(2)}
                    {order.reward_code && (
                      <span style={{ color: "var(--muted)", fontWeight: 500 }}>
                        {" "}(code {order.reward_code}, -${order.discount_applied?.toFixed(2)} discount applied)
                      </span>
                    )}
                  </span>
                )}
                {order.items && order.items.length > 0 ? order.items.map((item, i) => {
                  if (isSpookyFourPackLine(item.bundle_name)) {
                    const parsed = parseFlavorString(item.flavor);
                    const packs  = parsed[0]?.count || 1;
                    return (
                      <div key={i} style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                        <div>{item.bundle_name} ×{packs} · ${item.price.toFixed(2)}</div>
                        <div>Includes per pack:</div>
                        <ul style={{ margin: "2px 0", paddingLeft: "18px" }}>
                          {parsed.map(p => <li key={p.name}>{p.name} ×{p.count / packs}</li>)}
                        </ul>
                        <div>Total seasonal cookies: {item.quantity}</div>
                      </div>
                    );
                  }
                  return (
                    <span key={i} style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                      {item.bundle_name} · {item.flavor} · ${item.price.toFixed(2)}
                    </span>
                  );
                }) : (
                  <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                    {order.cookie} × {order.quanity}
                  </span>
                )}
              </div>
              {!order.cancelled && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <StatusBadge status={order.status || "Pending"} />
                  <select className="status-select" value={order.status || "Pending"}
                    onChange={e => handleUpdateStatus(order.id, e.target.value)}>
                    <option value="Pending">Pending</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Baking">Baking</option>
                    <option value="Ready">Ready</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              )}

              {/* ── Pickup lifecycle: pending -> confirmed -> picked_up ── */}
              {!order.cancelled && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
                  <span style={{
                    fontSize: "0.72rem", fontWeight: 700, padding: "2px 10px", borderRadius: "50px",
                    color: order.pickup_status === "picked_up" ? "#22c55e" : order.pickup_status === "confirmed" ? "var(--gold)" : "var(--muted)",
                    background: order.pickup_status === "picked_up" ? "rgba(34,197,94,0.14)" : order.pickup_status === "confirmed" ? "rgba(201,150,58,0.14)" : "rgba(107,114,128,0.14)",
                  }}>
                    Pickup: {order.pickup_status === "picked_up" ? "Picked Up" : order.pickup_status === "confirmed" ? "Confirmed" : "Pending"}
                  </span>

                  {order.pickup_status !== "picked_up" && (
                    confirmingPickup === order.id ? (
                      <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <input type="datetime-local" className="admin-datetime-input"
                          value={officialPickupInput}
                          onChange={e => setOfficialPickupInput(e.target.value)} />
                        <button className="admin-action-btn" disabled={!officialPickupInput}
                          onClick={() => handlePickupStatusUpdate(order.id, "confirmed", officialPickupInput)}>
                          Save
                        </button>
                        <button className="admin-action-btn"
                          onClick={() => { setConfirmingPickup(null); setOfficialPickupInput(""); }}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button className="admin-action-btn" onClick={() => setConfirmingPickup(order.id)}>
                          {order.pickup_status === "confirmed" ? "Reschedule" : "Confirm Pickup"}
                        </button>
                        <button className="admin-action-btn" onClick={() => handlePickupStatusUpdate(order.id, "picked_up")}>
                          Mark Picked Up
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}
              {order.cancelled && <StatusBadge status="Cancelled" />}
            </div>
          ));
        })()}

        {adminMsg && <p className="confirmation" style={{ marginTop: "20px" }}>{adminMsg}</p>}
      </div>
      </div>
    </main>
  );
}

export default AdminOrders;
