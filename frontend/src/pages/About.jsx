// About.jsx — tells Bob's story and builds customer trust.
// Personal, warm, and genuine — not a generic marketing page.

import { useEffect } from "react";
import tikLogo from "../components/tik.png";
import igLogo from "../components/ig.jpg";

function About() {
  useEffect(() => { document.title = "Bob's Cookies | About Us"; }, []);

  return (
    <main>

      {/* ── Hero Section ── */}
      <section className="about-hero">
        <h1 className="about-hero-heading">The Baker Behind the Box</h1>
      </section>

      {/* ── My Story Section ── */}
      <section className="about-story-section">
        <div className="about-story-card">
          <div className="about-story-text">
            <p>
              I'm Omarion, a Computer Science student at Mississippi State with a real
              passion for baking.
            </p>
            <p>
              Bob's Cookies started in the residence halls. As a Resident Advisor, I
              began making homemade cookies for my residents during move-in at the
              start of the semester. Seeing how much something as simple as a fresh
              cookie could make people feel welcome and at home is what inspired me to
              turn it into something bigger.
            </p>
            <p>
              Every cookie is made to order because I believe you can taste the
              difference when someone actually cares about what they're making. Every
              box I put together gets the same attention no matter the size of the
              order.
            </p>
            <p>
              I want every cookie to feel like something your grandma made on a Sunday
              afternoon, familiar, warm, and made with love.
            </p>
            <p className="about-story-closer">That's the heart of Bob's Cookies.</p>
          </div>
        </div>
      </section>

      {/* ── Follow Along ── */}
      <section className="contact-section">
        <h2 className="contact-section-heading">Follow Along</h2>
        <p className="contact-section-sub">Come see what's baking next</p>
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

    </main>
  );
}

export default About;
