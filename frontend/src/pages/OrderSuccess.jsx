// OrderSuccess.jsx — shown after the customer completes payment on Stripe.
//
// Stripe redirects the customer here with ?session_id=...&order_id=... in the URL.
// We fetch the order details from the backend and clear the cart.
//
// IMPORTANT: reward points are awarded inside the backend /webhook handler,
// NOT here.  By the time the customer lands on this page the Stripe webhook may
// or may not have arrived yet.  The displayed points_earned is an estimate
// based on cookie count.

import { useState, useEffect } from "react";
import { useSearchParams, Link, useNavigate } from "react-router-dom";
import useConfetti from "../hooks/useConfetti";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function OrderSuccess({ token, clearCart }) {
  const [searchParams]         = useSearchParams();
  const [order, setOrder]      = useState(null);
  const [loading, setLoading]  = useState(true);
  const [error, setError]      = useState("");
  const [tokenTimedOut, setTokenTimedOut] = useState(false);

  const navigate               = useNavigate();
  const { fireConfetti }       = useConfetti();

  const orderId = searchParams.get("order_id");

  // App.jsx may still be loading the token from localStorage on the first
  // render after Stripe redirects back here. Give it up to 5s to show up
  // before telling the customer to log in.
  useEffect(() => {
    if (token) {
      setTokenTimedOut(false);
      return;
    }

    const timer = setTimeout(() => setTokenTimedOut(true), 5000);
    return () => clearTimeout(timer);
  }, [token]);

  useEffect(() => {
    // If the user somehow lands here without an order ID, send them home
    if (!orderId) {
      navigate("/");
      return;
    }

    // Wait for the token to become available before fetching
    if (!token) return;

    // Fetch order details from the backend
    fetch(`${API}/order-success?order_id=${orderId}&token=${token}`)
      .then(res => {
        if (!res.ok) throw new Error("Order not found");
        return res.json();
      })
      .then(data => {
        setOrder(data);
        setLoading(false);

        // 🎉 Confetti celebration on successful payment!
        fireConfetti();

        // Clear the cart — payment is complete, no need to keep items
        if (clearCart) clearCart();
      })
      .catch(() => {
        setError("We could not load your order details. Check Order History for your order.");
        setLoading(false);
      });
  }, [orderId, token]);


  // ── Waiting for token state ─────────────────────────────────────────────────
  if (!token && !tokenTimedOut) {
    return (
      <main className="order-wrapper page-transition">
        <div className="order-form success-page">
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <p style={{ color: "var(--muted)", fontSize: "1rem" }}>
              Loading your order...
            </p>
          </div>
        </div>
      </main>
    );
  }

  // ── Token never showed up ───────────────────────────────────────────────────
  if (!token && tokenTimedOut) {
    return (
      <main className="order-wrapper page-transition">
        <div className="order-form success-page">
          <h1>Payment Received</h1>
          <p style={{ color: "var(--muted)", margin: "16px 0 24px" }}>
            Please log in to view your order details.
          </p>
          <div className="success-buttons">
            <Link to="/login">
              <button>Log In</button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <main className="order-wrapper page-transition">
        <div className="order-form success-page">
          <div style={{ textAlign: "center", padding: "60px 0" }}>
            <p style={{ color: "var(--muted)", fontSize: "1rem" }}>
              Confirming your payment...
            </p>
          </div>
        </div>
      </main>
    );
  }

  // ── Error state ────────────────────────────────────────────────────────────
  if (error || !order) {
    return (
      <main className="order-wrapper page-transition">
        <div className="order-form success-page">
          <h1>Payment Received</h1>
          <p style={{ color: "var(--muted)", margin: "16px 0 24px" }}>
            {error || "Your payment was successful! Check Order History for your order details."}
          </p>
          <div className="success-buttons">
            <Link to="/orders/history">
              <button>View Order History</button>
            </Link>
            <Link to="/">
              <button style={{ background: "transparent", color: "var(--gold)", border: "1px solid rgba(201,150,58,0.4)" }}>
                Go Home
              </button>
            </Link>
          </div>
        </div>
      </main>
    );
  }


  // ── Success state ──────────────────────────────────────────────────────────
  return (
    <main className="order-wrapper page-transition">
      <div className="order-form success-page">

        {/* Animated check icon */}
        <div className="success-icon">
          <i
            className="ti ti-circle-check"
            style={{ fontSize: "64px", color: "var(--gold)" }}
          />
        </div>

        <h1>Order Confirmed!</h1>

        {/* Prominent order number */}
        <p className="order-number-display">
          Order {order.order_number}
        </p>

        {/* Order summary card */}
        <div className="success-summary">
          <p><strong>Name:</strong> {order.name}</p>
          <p><strong>Email:</strong> {order.email}</p>
          <p><strong>Cookies:</strong> {order.quanity}</p>
          <p>
            <strong>Fulfillment:</strong>{" "}
            {order.delivery_method === "delivery" ? "Delivery" : "Pickup"}
          </p>
          {order.instructions && (
            <p><strong>Notes:</strong> {order.instructions}</p>
          )}
          {order.is_gift && order.gift_recipient && (
            <p><strong>Gift for:</strong> {order.gift_recipient}</p>
          )}
          <p className="points-earned">
            <i className="ti ti-star-filled" style={{ marginRight: "6px" }} />
            You earned {order.points_earned} reward points!
          </p>
          {order.reward_progress && (
            <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginTop: "4px" }}>
              {order.reward_progress.best_claimable ? (
                <>You can claim {/^\d/.test(order.reward_progress.best_claimable) ? "" : "a "}
                  <strong>{order.reward_progress.best_claimable}</strong> now on your{" "}
                  <Link to="/rewards">Rewards</Link> page!</>
              ) : (
                <>Just <strong>{order.reward_progress.points_to_next.toLocaleString()} more points</strong> until{" "}
                  {/^\d/.test(order.reward_progress.next_tier_label) ? "" : "a "}{order.reward_progress.next_tier_label}. <Link to="/rewards">See your rewards</Link></>
              )}
            </p>
          )}
        </div>

        <p className="stripe-notice">
          We will reach out to you within 24 hours to arrange your pickup in the Starkville, MS area.
        </p>

        {/* What happens next */}
        <div className="success-next-steps">
          <p style={{ color: "var(--gold)", fontWeight: 600, marginBottom: "12px" }}>
            What happens next
          </p>
          <p>1. We will start preparing your order shortly.</p>
          <p>2. You will receive order status updates in the app.</p>
          <p>3. Track your order in Order History at any time.</p>
        </div>

        {/* Action buttons */}
        <div className="success-buttons">
          <Link to="/orders/history">
            <button style={{
              background: "var(--gold)", color: "var(--bg)",
              border: "none", borderRadius: "50px",
              padding: "13px 28px", fontFamily: "var(--font-display)",
              fontWeight: 700, cursor: "pointer", fontSize: "0.95rem",
            }}>
              View Order History
            </button>
          </Link>
          <Link to="/bundles">
            <button style={{
              background: "transparent", color: "var(--gold)",
              border: "1px solid rgba(201,150,58,0.4)", borderRadius: "50px",
              padding: "12px 24px", cursor: "pointer", fontSize: "0.95rem",
            }}>
              Order Again
            </button>
          </Link>
        </div>

      </div>
    </main>
  );
}

export default OrderSuccess;
