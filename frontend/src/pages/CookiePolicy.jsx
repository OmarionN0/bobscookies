import { useEffect } from "react";

function CookiePolicy() {
  useEffect(() => { document.title = "Bob's Cookies | Cookie Policy"; }, []);
  return (
    <main className="order-wrapper">
      {/* .order-wrapper lays its direct children out in a row by default
          (same fix as Rewards/Profile/Orders) — grouping heading + content
          into one column wrapper keeps them stacked instead of side by side. */}
      <div className="legal-page">
      <h1>Cookie Policy</h1>
      <div className="order-form">
        <p style={{color: "var(--muted)"}}>Last updated: June 2026</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>1. The Delicious Kind</h2>
        <p>Yes, we sell cookies — the Chocolate Chip, Biscoff, Red Velvet, Chocolate Fudge Brookie and Triple Chocolate kind. Fresh baked to order and ready for pickup. But this policy is about the digital kind.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>2. What Are Digital Cookies?</h2>
        <p>Digital cookies are small text files stored on your device when you visit our website. They help us provide you with a better experience by remembering your preferences and keeping you logged in.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>3. Cookies We Use</h2>
        <p>We use essential cookies necessary for the website to function, including authentication tokens to keep you logged in securely. These cookies expire after 30 minutes of inactivity for your security. We do not use advertising, tracking or analytics cookies.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>4. Third Party Cookies</h2>
        <p>We do not use any third party advertising networks or tracking services on our website. Your browsing activity on Bob's Cookies remains private and is never shared with advertisers.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>5. Managing Cookies</h2>
        <p>You can control cookies through your browser settings. Please note that disabling essential cookies may affect the functionality of our website, including your ability to stay logged in and complete orders.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>6. Contact Us</h2>
        <p>Questions about our Cookie Policy? Contact us at bobscookies@gmail.com.</p>
      </div>
      </div>
    </main>
  );
}
export default CookiePolicy;