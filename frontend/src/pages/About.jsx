// About.jsx — tells Bob's story and builds customer trust.
// Personal, warm, and genuine — not a generic marketing page.

import { useEffect } from "react";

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

    </main>
  );
}

export default About;
