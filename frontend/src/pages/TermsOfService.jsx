import { useEffect } from "react";

function TermsOfService() {
  useEffect(() => { document.title = "Bob's Cookies | Terms of Service"; }, []);
  return (
    <main className="order-wrapper">
      <h1>Terms of Service</h1>
      <div className="order-form">
        <p style={{color: "var(--muted)"}}>Last updated: June 2026</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>1. Agreement to Terms</h2>
        <p>By accessing or using Bob's Cookies website and services, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our services.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>2. Use of Our Services</h2>
        <p>You must be at least 13 years old to create an account. You agree to provide accurate and complete information when creating your account and placing orders. You are responsible for maintaining the confidentiality of your account credentials.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>3. Orders and Payment</h2>
        <p>All orders are subject to availability and confirmation. We reserve the right to refuse or cancel any order for any reason including product availability, errors in pricing or product description, or suspected fraudulent activity. Payment is due at the time of ordering.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>4. Minimum Order Policy</h2>
        <p>Online orders require a minimum purchase of 4 cookies. Individual cookies are available exclusively at in-person pop-up events. We reserve the right to modify this policy at any time.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>5. Allergen Disclaimer</h2>
        <p>Our products are made in a home kitchen that processes wheat, eggs, dairy, soy, and tree nuts. While we take precautions, we cannot guarantee our products are free from allergens. Customers with severe allergies should exercise caution and contact us before ordering.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>6. Intellectual Property</h2>
        <p>All content on this website including text, graphics, logos, images and software is the property of Bob's Cookies and is protected by applicable intellectual property laws. You may not reproduce, distribute or create derivative works without our express written permission.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>7. Limitation of Liability</h2>
        <p>Bob's Cookies shall not be liable for any indirect, incidental, special or consequential damages arising from your use of our services or products. Our total liability shall not exceed the amount you paid for the order in question.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>8. Governing Law</h2>
        <p>These Terms of Service shall be governed by and construed in accordance with the laws of the State of Mississippi, without regard to its conflict of law provisions.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>9. Changes to Terms</h2>
        <p>We reserve the right to modify these terms at any time. We will provide notice of significant changes by updating the date at the top of this page. Your continued use of our services after changes constitutes acceptance of the new terms.</p>

        <h2 style={{color: "var(--gold)", marginTop: "20px"}}>10. Contact Us</h2>
        <p>Questions about our Terms of Service? Contact us at bobscookies@gmail.com or (662) 555-0100.</p>
      </div>
    </main>
  );
}
export default TermsOfService;