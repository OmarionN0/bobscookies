import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { SPOOKY_FLAVORS } from "../spookyLineup";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// SpookyLineup — temporary seasonal homepage takeover, replacing Fan
// Favorites while active (see spookyLineup.js for the on/off switch and the
// shared flavor data — Menu.jsx's seasonal preview consumes the same array).
//
// Swap in a real seal image by setting SEAL_IMAGE below — until then it
// intentionally renders nothing (no placeholder box, no broken image) and
// the header layout closes the gap naturally.
const SEAL_IMAGE = null; // e.g. "/images/seasonal/spooky-lineup-seal.png"

function FlavorCookie({ flavor, image }) {
  return (
    <div className="spooky-flavor" style={{ "--accent": flavor.accent }}>
      <div className="spooky-flavor-glow" aria-hidden="true" />
      <div className="spooky-flavor-image">
        <img src={image} alt={flavor.alt} loading="lazy" width="320" height="320" />
      </div>
      <h3 className="spooky-flavor-name">{flavor.name}</h3>
      <p className="spooky-flavor-desc">{flavor.description}</p>
    </div>
  );
}

// Resolves a flavor's photo: once a real product row exists for it (matched
// by name, same convention as SpookyMenuPreview.jsx), its live image_square/
// image field wins — the same fields the Admin Panel's existing photo
// upload/crop tool already edits for every other flavor. So changing a
// seasonal thumbnail is just an admin edit, no code change, no redeploy.
// Falls back to the static seasonal photo whenever there's no DB match yet
// or no photo has been set on that row.
function resolveImage(flavor, product) {
  return product?.image_square || product?.image || flavor.image;
}

function SpookyLineup({ onFirstLoad }) {
  const [cookiesByName, setCookiesByName] = useState({});

  useEffect(() => {
    fetch(`${API}/cookies`)
      .then(r => r.json())
      .then(data => {
        const map = {};
        if (Array.isArray(data)) data.forEach(c => { map[c.name] = c; });
        setCookiesByName(map);
        if (onFirstLoad) onFirstLoad(resolveImage(SPOOKY_FLAVORS[0], map[SPOOKY_FLAVORS[0].name]));
      })
      .catch(() => { if (onFirstLoad) onFirstLoad(resolveImage(SPOOKY_FLAVORS[0], null)); });
  }, []);

  return (
    <section className="spooky-lineup" aria-labelledby="spooky-lineup-heading">
      <div className="spooky-lineup-fade spooky-lineup-fade-top" aria-hidden="true" />

      <div className="spooky-lineup-inner">
        <div className="spooky-lineup-header">
          {SEAL_IMAGE && (
            <img src={SEAL_IMAGE} alt="" className="spooky-lineup-seal" aria-hidden="true" />
          )}
          <span className="spooky-lineup-eyebrow">Bob's Cookies</span>
          <h2 id="spooky-lineup-heading" className="spooky-lineup-heading">The Spooky Lineup</h2>
          <p className="spooky-lineup-subtext">Four limited drops. Here for spooky season.</p>
        </div>

        <div className="spooky-lineup-grid">
          {SPOOKY_FLAVORS.map(flavor => (
            <FlavorCookie key={flavor.key} flavor={flavor} image={resolveImage(flavor, cookiesByName[flavor.name])} />
          ))}
        </div>

        <div className="spooky-lineup-cta-block">
          <Link to="/bundles#spooky-four-pack" className="cotm-order-btn spooky-lineup-cta">Shop the Spooky Lineup</Link>
          <span className="spooky-lineup-meta">Available for a limited time</span>
        </div>
      </div>

      <div className="spooky-lineup-fade spooky-lineup-fade-bottom" aria-hidden="true" />
    </section>
  );
}

export default SpookyLineup;
