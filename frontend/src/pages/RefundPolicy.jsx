import { useEffect } from "react";

function RefundPolicy() {
  useEffect(() => { document.title = "Bob's Cookies | Refund Policy"; }, []);
  return (
    <main className="order-wrapper">
      <h1>Refund Policy</h1>
      <div className="order-form">
        <p style={{color: "var(--muted)"}}>Last updated: June 2026</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>1. Our Satisfaction Guarantee</h2>
        <p>At Bob's Cookies, we take pride in every cookie we bake. Your satisfaction is our top priority. If you are not completely satisfied with your order, we will work with you to make it right.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>2. Eligible Refunds</h2>
        <p>You are eligible for a full refund or replacement order under the following circumstances: cookies arrive damaged or in unsatisfactory condition, your order is incorrect or incomplete, product quality does not meet our advertised standards, or your order is significantly delayed beyond the estimated timeframe.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>3. How to Request a Refund</h2>
        <p>To request a refund, please contact us within 24 hours of receiving your order. You can reach us at bobscookies@gmail.com or (662) 555-0100. Please include your order details, a description of the issue and photos if applicable. We will respond within 24 hours.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>4. Refund Processing</h2>
        <p>Once your refund is approved, it will be processed within 3-5 business days. Refunds will be issued to your original payment method. You will receive an email confirmation when your refund has been processed.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>5. Non-Refundable Situations</h2>
        <p>We are unable to offer refunds in the following situations: incorrect delivery information provided by the customer, orders cancelled after baking has commenced, personal taste preferences not related to product quality, or requests made more than 24 hours after delivery.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>6. Order Cancellations</h2>
        <p>Orders may be cancelled for a full refund up to 2 hours after placement. After baking has begun, cancellations are not eligible for refunds. To cancel an order, please contact us immediately at bobscookies@gmail.com.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>7. Contact Us</h2>
        <p>Questions about our Refund Policy? Contact us at bobscookies@gmail.com or (662) 555-0100. We are committed to resolving any issues quickly and fairly.</p>
      </div>
    </main>
  );
}
export default RefundPolicy;