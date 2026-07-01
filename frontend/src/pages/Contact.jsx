// Contact.jsx — all business info, hours, social links, FAQ.
// Business hours highlight today automatically via JavaScript.
// FAQ accordion uses local state (no external libraries).

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import tikLogo from "../components/tik.png";
import igLogo from "../components/ig.jpg";
import gmailLogo from "../components/gma.png";

function Contact() {
  useEffect(() => { document.title = "Bob's Cookies | Contact"; }, []);

  const [openFaq, setOpenFaq] = useState(null);
  function toggleFaq(i) { setOpenFaq(openFaq === i ? null : i); }

  // getDay() returns 0 = Sunday, 1 = Monday … 6 = Saturday
  const TODAY_NUM = new Date().getDay();

  const HOURS = [
    { day: "Monday",    hours: "9am to 8pm",  dayNum: 1 },
    { day: "Tuesday",   hours: "9am to 8pm",  dayNum: 2 },
    { day: "Wednesday", hours: "9am to 8pm",  dayNum: 3 },
    { day: "Thursday",  hours: "9am to 8pm",  dayNum: 4 },
    { day: "Friday",    hours: "9am to 9pm",  dayNum: 5 },
    { day: "Saturday",  hours: "10am to 9pm", dayNum: 6 },
    { day: "Sunday",    hours: "Closed",       dayNum: 0 },
  ];

  const FAQS = [
    { q: "How far in advance should I order?",
      a: "We recommend ordering at least 24 hours in advance for best results. Same day orders may be available depending on capacity." },
    { q: "Do you deliver?",
      a: "Yes! We offer delivery in the Starkville and MSU area. A delivery fee may apply depending on distance." },
    { q: "What is your minimum order?",
      a: "Our minimum online order is 4 cookies. Individual cookies are available at our pop-up events only." },
    { q: "Do you accommodate allergies?",
      a: "Please contact us before ordering if you have severe allergies. Our cookies are made in a home kitchen that processes wheat, eggs, dairy, soy and tree nuts." },
    { q: "Can I place a custom order?",
      a: "Absolutely! Contact us for custom orders, catering and party packs. We love working with customers on special requests." },
  ];

  // Emoji icons for contact cards
  const CONTACT_CARDS = [
    { icon: "📧", title: "Email Us",     detail: "ordersbobscookies@gmail.com",
      sub: "We respond within 24 hours", href: "mailto:ordersbobscookies@gmail.com" },
    { icon: "📍", title: "Location",     detail: "Starkville MS",
      sub: "Pickup and delivery available", href: null },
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
      </section>

      {/* ── Business Hours ── */}
      <section className="contact-section">
        <h2 className="contact-section-heading">Business Hours</h2>
        <div className="hours-table">
          {HOURS.map((row, i) => (
            <div key={i} className={`hours-row ${row.dayNum === TODAY_NUM ? "hours-row-today" : ""}`}>
              <span className="hours-day">
                {row.day}
                {row.dayNum === TODAY_NUM && <span className="hours-today-tag">Today</span>}
              </span>
              <span className={`hours-time ${row.hours === "Closed" ? "hours-closed" : ""}`}>
                {row.hours}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Social Media ── */}
      <section className="contact-section">
        <h2 className="contact-section-heading">Follow Us</h2>
        <p className="contact-section-sub">Stay up to date with new flavors and pop-up events</p>
        <div className="social-cards-grid">
          <a href="https://tiktok.com/@MrBakenShake" target="_blank" rel="noopener noreferrer" className="social-platform-card">
            <span className="social-platform-icon">
              <img src={tikLogo} alt="TikTok" width="44" height="44" style={{ objectFit: "contain" }}/>
            </span>
            <span className="social-platform-name">TikTok</span>
            <span className="social-platform-handle">@bobscookies.co</span>
          </a>
          <a href="https://bobscookies.co" target="_blank" rel="noopener noreferrer" className="social-platform-card">
            <span className="social-platform-icon">
              <img src={igLogo} alt="Instagram" width="44" height="44" style={{ objectFit: "contain", borderRadius: "10px" }}/>
            </span>
            <span className="social-platform-name">Instagram</span>
            <span className="social-platform-handle">@BobsCookies</span>
          </a>
          <a href="mailto:ordersbobscookies@gmail.com" className="social-platform-card">
            <span className="social-platform-icon">
              <img src={gmailLogo} alt="Gmail" width="44" height="44" style={{ objectFit: "contain" }}/>
            </span>
            <span className="social-platform-name">Gmail</span>
            <span className="social-platform-handle">ordersbobscookies@gmail.com</span>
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
            <strong style={{ color: "var(--gold)" }}>$3.50 each</strong>.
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
