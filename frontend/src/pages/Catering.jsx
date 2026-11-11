// Catering.jsx — inquiry form for large events and bulk cookie orders.

import { useState, useEffect } from "react";
import useScrollReveal from "../hooks/useScrollReveal";
import Icon from "../components/Icon";
import { bundleVisibleCookies } from "../spookyLineup";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const EVENT_TYPES = [
  "Birthday Party", "Office Event", "Greek Life Event",
  "Wedding or Shower", "Graduation", "Other",
];

const HOW_HEARD = [
  "TikTok", "Instagram", "Word of Mouth", "Google", "Flyer", "Other",
];

const PRICING = [
  { qty: "24 cookies", price: "$70.00", label: "Small Party" },
  { qty: "36 cookies", price: "$100.00", label: "Medium Party" },
  { qty: "48 cookies", price: "$130.00", label: "Large Party" },
  { qty: "Custom",     price: "Contact us", label: "Custom Catering" },
];

function Catering() {
  useEffect(() => { document.title = "Bob's Cookies | Catering and Events"; }, []);

  const heroRef = useScrollReveal();
  const formRef = useScrollReveal({ delay: 100 });

  // Available cookie flavors fetched from the API
  const [flavors, setFlavors] = useState([]);
  useEffect(() => {
    fetch(`${API}/cookies`)
      .then(r => r.json())
      .then(d => setFlavors(Array.isArray(d) ? bundleVisibleCookies(d.filter(c => c.instock)) : []));
  }, []);

  const [form, setForm] = useState({
    name: "", email: "", phone: "",
    event_type: EVENT_TYPES[0],
    event_date: "",
    guests: "",
    special_requests: "",
    source: HOW_HEARD[0],
  });
  const [selectedFlavors, setSelectedFlavors] = useState([]);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState("");

  // Auto-calculate cookies needed: guests × 2
  const cookiesNeeded = form.guests ? parseInt(form.guests) * 2 : 0;

  function handleField(key, value) {
    setForm(prev => ({ ...prev, [key]: value }));
  }

  function toggleFlavor(name) {
    setSelectedFlavors(prev =>
      prev.includes(name) ? prev.filter(f => f !== name) : [...prev, name]
    );
  }

  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!form.name || !form.email || !form.phone || !form.event_date) {
      setError("Please fill in all required fields.");
      return;
    }
    if (!form.guests || parseInt(form.guests) < 1) {
      setError("Please enter the number of guests.");
      return;
    }

    setLoading(true);
    fetch(`${API}/catering`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        ...form,
        guests:          parseInt(form.guests),
        cookies_needed:  cookiesNeeded,
        flavors:         selectedFlavors.join(", "),
      }),
    })
      .then(r => r.json())
      .then(data => {
        setLoading(false);
        if (data.error) { setError(data.error); return; }
        setSubmitted(true);
      })
      .catch(() => { setLoading(false); setError("Something went wrong. Please try again."); });
  }

  if (submitted) {
    return (
      <main className="page-transition">
        <div className="catering-success">
          <Icon name="confetti" size={48} style={{ color: "var(--gold)" }} />
          <h1>Inquiry Received!</h1>
          <p>Thank you, {form.name}! We will reach out to {form.email} within 24 hours to discuss your event.</p>
          <p style={{ color: "var(--muted)", marginTop: "8px" }}>
            We are excited to bake for your {form.event_type.toLowerCase()}!
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="page-transition">

      {/* ── Hero ── */}
      <section className="catering-hero" ref={heroRef}>
        <h1>Catering and Events</h1>
        <p className="catering-hero-sub">
          Feeding a crowd? We have got you covered.
          Perfect for birthdays, office events, Greek life and more.
        </p>
      </section>

      {/* ── Pricing Tiers ── */}
      <section className="catering-pricing">
        <h2>Bulk Pricing</h2>
        <div className="catering-pricing-grid">
          {PRICING.map((tier, i) => (
            <div key={i} className="catering-price-card">
              <span className="catering-price-label">{tier.label}</span>
              <span className="catering-price-qty">{tier.qty}</span>
              <span className="catering-price-amount">{tier.price}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ── Inquiry Form ── */}
      <section className="catering-form-section" ref={formRef}>
        <h2>Tell Us About Your Event</h2>

        <form className="order-form catering-form" onSubmit={handleSubmit}>
          <div className="form-grid">

            <div className="field-wrapper">
              <label>Your Name *</label>
              <input type="text" placeholder="Full name" value={form.name}
                onChange={e => handleField("name", e.target.value)} required />
            </div>

            <div className="field-wrapper">
              <label>Email *</label>
              <input type="email" placeholder="your@email.com" value={form.email}
                onChange={e => handleField("email", e.target.value)} required />
            </div>

            <div className="field-wrapper">
              <label>Phone Number *</label>
              <input type="tel" placeholder="(662) 555-0100" value={form.phone}
                onChange={e => handleField("phone", e.target.value)} required />
            </div>

            <div className="field-wrapper">
              <label>Event Type *</label>
              <select value={form.event_type} onChange={e => handleField("event_type", e.target.value)}>
                {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div className="field-wrapper">
              <label>Event Date *</label>
              <input type="date" value={form.event_date}
                onChange={e => handleField("event_date", e.target.value)} required />
            </div>

            <div className="field-wrapper">
              <label>Number of Guests *</label>
              <input type="number" min="1" placeholder="e.g. 30" value={form.guests}
                onChange={e => handleField("guests", e.target.value)} required />
              {cookiesNeeded > 0 && (
                <p style={{ color: "var(--gold)", fontSize: "0.82rem", marginTop: "4px" }}>
                  Estimated {cookiesNeeded} cookies needed (2 per guest)
                </p>
              )}
            </div>

          </div>

          {/* Flavor preferences */}
          {flavors.length > 0 && (
            <div className="field-wrapper full-width" style={{ marginTop: "8px" }}>
              <label>Flavor Preferences (select all that interest you)</label>
              <div className="catering-flavors-grid">
                {flavors.map(f => (
                  <label key={f.id} className="register-checkbox-label">
                    <input type="checkbox" checked={selectedFlavors.includes(f.name)}
                      onChange={() => toggleFlavor(f.name)} />
                    <span>{f.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="field-wrapper full-width">
            <label>Special Requests</label>
            <textarea placeholder="Allergies, flavor quantities, delivery info, anything else we should know"
              value={form.special_requests} onChange={e => handleField("special_requests", e.target.value)}
              style={{ height: "100px" }} />
          </div>

          <div className="field-wrapper">
            <label>How did you hear about us?</label>
            <select value={form.source} onChange={e => handleField("source", e.target.value)}>
              {HOW_HEARD.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {error && <p style={{ color: "red", fontSize: "0.9rem" }}>{error}</p>}

          <button type="submit" disabled={loading} style={{ marginTop: "8px" }}>
            {loading ? "Sending..." : "Send Inquiry"}
          </button>
        </form>
      </section>

    </main>
  );
}

export default Catering;
