// Contact.jsx — all business info, hours, social links, FAQ.
// Business hours highlight today automatically via JavaScript.
// FAQ accordion uses local state (no external libraries).

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import tikLogo from "../components/tik.png";
import igLogo from "../components/ig.jpg";

function Contact() {
  useEffect(() => { document.title = "Bob's Cookies | Contact"; }, []);

  const [openFaq, setOpenFaq] = useState(null);
  function toggleFaq(i) { setOpenFaq(openFaq === i ? null : i); }

  const FAQS = [
    { q: "How far in advance should I order?",
      a: "We recommend ordering at least 24 hours in advance for best results. Same day orders may be available depending on capacity." },
    { q: "Do you deliver?",
      a: "We are pickup only in the Starkville, MS area. After placing your order we will reach out within 24 hours to arrange your pickup." },
    { q: "What is your minimum order?",
      a: "Any of our bundles — our smallest is currently a 2-cookie box. Individual cookies are available at our pop-up events only." },
    { q: "Do you accommodate allergies?",
      a: "Please contact us before ordering if you have severe allergies. Our cookies are made in a home kitchen that processes wheat, eggs, dairy, soy and tree nuts." },
    { q: "Can I place a custom order?",
      a: "Absolutely! Contact us for custom orders, catering and party packs. We love working with customers on special requests." },
  ];

  const CONTACT_CARDS = [
    { icon: "📩", title: "Email Us", detail: "ordersbobscookies@gmail.com",
      sub: "We respond within 24 hours", href: "mailto:ordersbobscookies@gmail.com" },
    { icon: "📍", title: "Location", detail: "Starkville MS",
      sub: "Pickup only in the Starkville, MS area", href: null },
  ];

  return (
    <main>

      {/* ── Hero ── */}
      <section className="contact-hero">
        <h1 className="contact-hero-heading">Get In Touch</h1>
        <p className="contact-hero-sub">We would love to hear from you</p>
      </section>

      {/* ── Contact Info Cards ── */}
      <section className="contact-section">
        <div className="contact-cards-grid">
          {CONTACT_CARDS.map((card, i) => (
            <div key={i} className="contact-card">
              <span className="contact-card-icon">{card.icon}</span>
              <h3 className="contact-card-title">{card.title}</h3>
              {card.href ? (
                <a href={card.href} className="contact-card-detail">{card.detail}</a>
              ) : (
                <span className="contact-card-detail">{card.detail}</span>
              )}
              <p className="contact-card-sub">{card.sub}</p>
            </div>
          ))}
        </div>
        <p className="stripe-notice" style={{ maxWidth: "560px", margin: "24px auto 0" }}>
          After placing your order you will be contacted within 24 hours to arrange your pickup.
        </p>
      </section>

      {/* ── Social Media ── */}
      <section className="contact-section">
        <h2 className="contact-section-heading">Follow Us</h2>
        <p className="contact-section-sub">Stay up to date with new flavors and pop-up events</p>
        <div className="social-cards-grid" style={{ justifyContent: "center" }}>
          <a href="https://www.tiktok.com/@bobscookie.co" target="_blank" rel="noopener noreferrer" className="social-platform-card">
            <span className="social-platform-icon">
              <img src={tikLogo} alt="TikTok" width="44" height="44" style={{ objectFit: "contain" }}/>
            </span>
            <span className="social-platform-name">TikTok</span>
            <span className="social-platform-handle">@bobscookie.co</span>
          </a>
          <a href="https://www.instagram.com/bobscookies.co" target="_blank" rel="noopener noreferrer" className="social-platform-card">
            <span className="social-platform-icon">
              <img src={igLogo} alt="Instagram" width="44" height="44" style={{ objectFit: "contain", borderRadius: "10px" }}/>
            </span>
            <span className="social-platform-name">Instagram</span>
            <span className="social-platform-handle">@bobscookies.co</span>
          </a>
        </div>
      </section>

      {/* ── Pop-Up Events ── */}
      <section className="contact-section">
        <div className="popup-events-card">
          <h2 className="contact-section-heading" style={{ marginTop: 0 }}>Find Us On Campus</h2>
          <p className="popup-events-text">
            We host regular pop-up events around Mississippi State University.
            Follow our TikTok and Instagram to find out where we will be next.
          </p>
          <p className="popup-events-price">
            Individual cookies available at pop-up events for{" "}
            <strong style={{ color: "var(--gold)" }}>$3 each</strong>.
          </p>
        </div>
      </section>

      {/* ── FAQ Accordion ── */}
      <section className="contact-section">
        <h2 className="contact-section-heading">Frequently Asked Questions</h2>
        <div className="faq-list">
          {FAQS.map((item, i) => (
            <div key={i} className="faq-item">
              <button className="faq-question" onClick={() => toggleFaq(i)} aria-expanded={openFaq === i}>
                <span>{item.q}</span>
                <span className={`faq-chevron ${openFaq === i ? "faq-chevron-open" : ""}`}>›</span>
              </button>
              {openFaq === i && (
                <div className="faq-answer"><p>{item.a}</p></div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="contact-cta">
        <p className="contact-cta-text">Ready to place an order?</p>
        <Link to="/bundles">
          <button className="contact-cta-btn">Shop Bundles 🍪</button>
        </Link>
      </section>

    </main>
  );
}

export default Contact;
