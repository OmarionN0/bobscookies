import { useEffect } from "react";

function PrivacyPolicy() {
  useEffect(() => { document.title = "Bob's Cookies | Privacy Policy"; }, []);
  return (
    <main className="order-wrapper">
      {/* .order-wrapper lays its direct children out in a row by default
          (same fix as Rewards/Profile/Orders) — grouping heading + content
          into one column wrapper keeps them stacked instead of side by side. */}
      <div className="legal-page">
      <h1>Privacy Policy</h1>
      <div className="order-form">
        <p style={{color: "var(--muted)"}}>Last updated: August 2026</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>1. Introduction</h2>
        <p>Bob's Cookies ("we," "our," or "us") is committed to protecting your personal information. This Privacy Policy explains how we collect, use, disclose and safeguard your information when you visit our website or place an order with us.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>2. Information We Collect</h2>
        <p>We collect information you provide directly to us including your name, email address, phone number, pickup preferences and order history. We also collect technical information such as your IP address, browser type and device information when you visit our website. We do not collect or store payment card information ourselves — see "Payment Processing" below.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>3. How We Use Your Information</h2>
        <p>We use your information to process and fulfill your orders, send order confirmations and pickup updates, respond to your comments and questions, send promotional communications if you opt in, improve our website and services, and comply with legal obligations.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>4. Payment Processing</h2>
        <p>We do not process or store payment information through our website. Payment is collected in person at pickup using Square, a third-party payment processor, via card (contactless/tap, chip, or swipe) or cash. When you pay by card, Square collects and processes your payment information directly as part of completing that transaction, subject to Square's own privacy practices. We do not receive or store your full card number.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>5. Information Sharing</h2>
        <p>We do not sell, trade or rent your personal information to third parties. We may share your information with trusted service providers who assist us in operating our website and conducting our business — such as our payment processor (Square) and email provider — provided they agree to keep your information confidential.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>6. Data Security</h2>
        <p>We implement industry-standard security measures including password encryption, secure HTTPS connections and regular security audits to protect your personal information. However, no method of transmission over the internet is 100% secure.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>7. Your Rights</h2>
        <p>You have the right to access, correct or delete your personal information at any time through your account settings. You may also opt out of marketing communications by contacting us directly.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>8. Children's Privacy</h2>
        <p>Our website is not directed to children under 13. We do not knowingly collect personal information from children under 13. If you believe we have collected information from a child under 13, please contact us immediately.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>9. Changes to This Policy</h2>
        <p>We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new policy on this page and updating the date at the top.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>10. Contact Us</h2>
        <p>If you have questions about this Privacy Policy, please contact us at bobscookies@gmail.com or (662) 555-0100.</p>
      </div>
      </div>
    </main>
  );
}
export default PrivacyPolicy;
