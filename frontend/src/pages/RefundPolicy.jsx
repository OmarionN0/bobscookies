import { useEffect } from "react";

function RefundPolicy() {
  useEffect(() => { document.title = "Bob's Cookies | Refund Policy"; }, []);
  return (
    <main className="order-wrapper">
      {/* .order-wrapper lays its direct children out in a row by default
          (same fix as Rewards/Profile/Orders) — grouping heading + content
          into one column wrapper keeps them stacked instead of side by side. */}
      <div className="legal-page">
      <h1>Refund Policy</h1>
      <div className="order-form">
        <p style={{color: "var(--muted)"}}>Last updated: August 2026</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>1. Our Satisfaction Guarantee</h2>
        <p>At Bob's Cookies, we take pride in every cookie we bake. Your satisfaction is our top priority. If you are not completely satisfied with your order, we will work with you to make it right.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>2. Payment Is Collected at Pickup</h2>
        <p>We do not charge you when you place an order online — your order is a reservation, and payment is collected in person when you pick it up, by cash or by card (contactless/tap, chip, or swipe) through our Square card reader. Because nothing is charged in advance, most issues can simply be resolved before payment is taken: if something is wrong with your order at pickup, let us know before we run your payment and we will correct it or adjust what you're charged.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>3. Eligible Refunds or Adjustments</h2>
        <p>You are eligible for a refund, adjustment, or replacement order under the following circumstances: cookies arrive damaged or in unsatisfactory condition, your order is incorrect or incomplete, product quality does not meet our advertised standards, or an issue is discovered after you have already paid at pickup.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>4. How to Request a Refund After Payment</h2>
        <p>To request a refund after you've already paid at pickup, please contact us within 24 hours at bobscookies@gmail.com or (662) 555-0100. Please include your order details, a description of the issue and photos if applicable. We will respond within 24 hours.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>5. Refund Processing</h2>
        <p>How a refund is processed depends on how you paid: if you paid by card through Square, the refund is issued back to your original card through Square and may take several business days to appear, depending on your card issuer. If you paid by cash, the refund is handled directly with you in person or by another method we agree on, since a cash payment cannot be reversed electronically. You will receive a confirmation once your refund has been processed.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>6. Non-Refundable Situations</h2>
        <p>We are unable to offer refunds or adjustments in the following situations: incorrect contact or pickup information provided by the customer, personal taste preferences not related to product quality, or requests made more than 24 hours after pickup. Since payment is only ever collected at pickup, reservations that are canceled or go unclaimed before payment is taken do not require a refund — there is simply nothing to un-charge.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>7. Order Cancellations</h2>
        <p>Reservations may be canceled without penalty up to 1 hour after placement from your Order History page. After that window, or once we've begun baking, cancellations are no longer guaranteed. To cancel, please use Order History or contact us immediately at bobscookies@gmail.com. See our Terms of Service for our no-show policy if a confirmed pickup is missed entirely.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>8. Contact Us</h2>
        <p>Questions about our Refund Policy? Contact us at bobscookies@gmail.com or (662) 555-0100. We are committed to resolving any issues quickly and fairly.</p>
      </div>
      </div>
    </main>
  );
}
export default RefundPolicy;
