// NewCookieBanner — homepage callout announcing flavors added in the last
// NEW_COOKIE_DAYS days. Fully automatic: adding a cookie in the Admin Panel
// stamps its created_at (see add_cookie in main.py), and it shows here until
// it ages out, goes out of stock, or the visitor dismisses it. Cookies that
// existed before created_at was introduced have it NULL, so they never show.
//
// Dismissal is per-visitor (localStorage) and keyed by the newest cookie's
// id, so dismissing one announcement doesn't hide the next new flavor.

import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { nonSeasonalCookies } from "../spookyLineup";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const NEW_COOKIE_DAYS = 14;
const DISMISS_KEY = id => `new-cookie-banner-dismissed-${id}`;

function isDismissed(id) {
  try { return localStorage.getItem(DISMISS_KEY(id)) === "1"; } catch { return false; }
}

function NewCookieBanner() {
  const [newCookies, setNewCookies] = useState([]);
  const [dismissed, setDismissed]   = useState(false);

  useEffect(() => {
    const cutoff = Date.now() - NEW_COOKIE_DAYS * 24 * 60 * 60 * 1000;
    fetch(`${API}/cookies`)
      .then(r => r.json())
      .then(data => {
        if (!Array.isArray(data)) return;
        const fresh = nonSeasonalCookies(data)
          .filter(c => c.instock && c.created_at && Date.parse(c.created_at) >= cutoff)
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        setNewCookies(fresh);
        if (fresh.length) setDismissed(isDismissed(fresh[0].id));
      })
      .catch(() => {});
  }, []);

  if (newCookies.length === 0 || dismissed) return null;

  const [newest, ...others] = newCookies;

  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY(newest.id), "1"); } catch { /* private mode etc. */ }
    setDismissed(true);
  }

  return (
    <section className="new-cookie-banner" aria-labelledby="new-cookie-banner-heading">
      {(newest.image_square || newest.image) && (
        <img className="new-cookie-banner-photo" src={newest.image_square || newest.image} alt={newest.name} />
      )}
      <div className="new-cookie-banner-body">
        <span className="new-cookie-banner-eyebrow">Just Added</span>
        <h2 id="new-cookie-banner-heading" className="new-cookie-banner-heading">{newest.name}</h2>
        {newest.description && <p className="new-cookie-banner-text">{newest.description}</p>}
        {others.length > 0 && (
          <p className="new-cookie-banner-also">Also new: {others.map(c => c.name).join(", ")}</p>
        )}
        <Link to="/bundles" className="cotm-order-btn new-cookie-banner-cta">Try it</Link>
      </div>
      <button type="button" className="new-cookie-banner-close" aria-label="Dismiss new flavor banner" onClick={dismiss}>
        ×
      </button>
    </section>
  );
}

export default NewCookieBanner;
