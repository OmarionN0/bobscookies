import { useEffect } from "react";

function TermsOfService() {
  useEffect(() => { document.title = "Bob's Cookies | Terms of Service"; }, []);
  return (
    <main className="order-wrapper">
      {/* .order-wrapper lays its direct children out in a row by default
          (same fix as Rewards/Profile/Orders) — grouping heading + content
          into one column wrapper keeps them stacked instead of side by side. */}
      <div className="legal-page">
      <h1>Terms of Service</h1>
      <div className="order-form">
        <p style={{color: "var(--muted)"}}>Last updated: August 2026</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>1. Agreement to Terms</h2>
        <p>By accessing or using Bob's Cookies website and services, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our services.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>2. Use of Our Services</h2>
        <p>You must be at least 13 years old to create an account. You agree to provide accurate and complete information when creating your account and placing orders. You are responsible for maintaining the confidentiality of your account credentials.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>3. Orders, Reservations, and Payment</h2>
        <p>Placing an order through our website reserves your requested items and pickup preference — it is not a completed purchase. We do not collect payment online. Your order becomes a finalized transaction only when payment is collected in person at pickup.</p>
        <p>We accept the following payment methods at pickup, processed through a Square card reader: contactless/tap, chip insert, and magnetic swipe. We also accept cash in person. We do not accept online payment, checks, or payment by mail for cookie orders.</p>
        <p>All orders are subject to availability and confirmation. We reserve the right to refuse or cancel any reservation for any reason, including product availability, errors in pricing or product description, or suspected fraudulent activity.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>4. Pickup Window and No-Shows</h2>
        <p>After you place an order, we will reach out to confirm an official pickup date and time. We ask that you pick up your order by the end of your confirmed pickup window. Since payment is only collected in person at pickup, no charge is made if a pickup is missed.</p>
        <p>Your first missed pickup carries no penalty — it will simply be recorded as a missed pickup on your account. If you miss a second pickup, we reserve the right to flag your account, require prepayment arrangements before we prepare future orders, or restrict your ability to place future orders.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>5. Minimum Order Policy</h2>
        <p>Online orders require the purchase of one of our bundles, listed on the Bundles page. Individual cookies are available exclusively at in-person pop-up events. We reserve the right to modify this policy at any time.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>6. Allergen Disclaimer</h2>
        <p>Our products are made in a home kitchen that processes wheat, eggs, dairy, soy, and tree nuts. While we take precautions, we cannot guarantee our products are free from allergens. Customers with severe allergies should exercise caution and contact us before ordering.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>7. Cottage Food Disclosure</h2>
        <p>Bob's Cookies operates as a home-based cottage food business under Mississippi's Cottage Food Law. Our products are prepared in a home kitchen that is not licensed or inspected as a commercial food establishment by the Mississippi State Department of Health (MSDH), consistent with the exemption available to qualifying cottage food operations. We follow safe food-handling practices in our kitchen. Please contact us with any questions about our food safety practices or cottage food status.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>8. Intellectual Property</h2>
        <p>All content on this website including text, graphics, logos, images and software is the property of Bob's Cookies and is protected by applicable intellectual property laws. You may not reproduce, distribute or create derivative works without our express written permission.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>9. Limitation of Liability</h2>
        <p>Bob's Cookies shall not be liable for any indirect, incidental, special or consequential damages arising from your use of our services or products. Our total liability shall not exceed the amount you paid for the order in question.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>10. Governing Law</h2>
        <p>These Terms of Service shall be governed by and construed in accordance with the laws of the State of Mississippi, without regard to its conflict of law provisions.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>11. Changes to Terms</h2>
        <p>We reserve the right to modify these terms at any time. We will provide notice of significant changes by updating the date at the top of this page. Your continued use of our services after changes constitutes acceptance of the new terms.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>12. Contact Us</h2>
        <p>Questions about our Terms of Service? Contact us at bobscookies@gmail.com or (662) 555-0100.</p>
      </div>
      </div>
    </main>
  );
}
export default TermsOfService;
