// About.jsx — tells Bob's story and builds customer trust.
// Personal, warm, and genuine — not a generic marketing page.

import { useEffect } from "react";
import { Link } from "react-router-dom";

function About() {
  useEffect(() => { document.title = "Bob's Cookies | About Us"; }, []);

  const VALUES = [
    "Quality over quantity always",
    "Fresh ingredients every time",
    "Fast and reliable service",
    "Making customers smile",
    "Building community one cookie at a time",
  ];

  // "Why Bob's Cookies" cards with original emojis
  const WHY_CARDS = [
    {
      icon:  "🍪",
      title: "Fresh To Order",
      text:  "Every cookie is baked fresh after you place your order. Never frozen. Never stale.",
    },
    {
      icon:  "❤️",
      title: "Made With Love",
      text:  "Each order gets my full attention. I take pride in every cookie that leaves my kitchen.",
    },
    {
      icon:  "🎓",
      title: "Student Built",
      text:  "Supporting Bob's Cookies means supporting a first gen student chasing his dream one cookie at a time.",
    },
  ];

  return (
    <main>

      {/* ── Hero Section ── */}
      <section className="about-hero">
        <h1 className="about-hero-heading">The Story Behind the Cookie</h1>
        <p className="about-hero-sub">Made with love in Starkville MS</p>
      </section>

      {/* ── My Story Section ── */}
      <section className="about-story-section">
        <div className="about-story-card">
          <h2 className="about-section-heading">Hi I'm Bob 👋</h2>
          <div className="about-story-text">
            <p>
              I'm Omarion Neal, a Computer Science student at Mississippi State University
              and a first generation college student from Holmes County Mississippi.
            </p>
            <p>
              I started Bob's Cookies because I wanted to combine two things I love:
              baking and building something of my own.
            </p>
            <p>
              Every cookie I bake is made fresh to order with quality ingredients and
              a whole lot of care. No shortcuts. No frozen dough. Just real cookies
              made the right way.
            </p>
            <p>
              Whether you're treating yourself after a long study session or ordering
              for your whole squad, I want every bite to feel like it was made
              just for you.
            </p>
            <p className="about-story-closer">Because it was.</p>
          </div>
        </div>
      </section>

      {/* ── Why Bob's Cookies Section ── */}
      <section className="about-why-section">
        <h2 className="about-section-heading" style={{ textAlign: "center" }}>
          Why Bob's Cookies?
        </h2>
        <div className="about-why-grid">
          {WHY_CARDS.map((card, i) => (
            <div key={i} className="about-why-card">
              <span className="about-why-icon">{card.icon}</span>
              <h3 className="about-why-title">{card.title}</h3>
              <p className="about-why-text">{card.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Our Values Section ── */}
      <section className="about-values-section">
        <div className="about-values-card">
          <h2 className="about-section-heading">What We Stand For</h2>
          <ul className="about-values-list">
            {VALUES.map((value, i) => (
              <li key={i} className="about-values-item">
                <span className="about-values-check">✦</span>
                {value}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Call to Action Section ── */}
      <section className="about-cta-section">
        <h2 className="about-cta-heading">Ready to Try One?</h2>
        <p className="about-cta-text">
          Order online for pickup or delivery in the Starkville area
        </p>
        <div className="about-cta-buttons">
          <Link to="/menu" className="about-cta-btn about-cta-btn-outline">
            View Our Menu
          </Link>
          <Link to="/bundles" className="about-cta-btn about-cta-btn-gold">
            Order Now 🍪
          </Link>
        </div>
      </section>

    </main>
  );
}

export default About;
