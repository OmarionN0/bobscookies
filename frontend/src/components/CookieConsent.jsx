// CookieConsent — slim banner at the bottom of the screen.
// Appears on first visit until the user accepts.
// Slides in from below with a smooth animation.
// Stored in: localStorage key "bobscookies-cookie-consent"

import { Link } from "react-router-dom";

function CookieConsent({ onAccept }) {
  return (
    <div className="cookie-consent-banner" role="complementary" aria-label="Cookie consent">
      <p className="cookie-consent-text">
        We use cookies to keep you logged in and remember your cart.
        We never track you for advertising.
      </p>
      <div className="cookie-consent-buttons">
        <button className="cookie-consent-accept" onClick={onAccept}>
          Accept
        </button>
        <Link to="/cookie-policy" className="cookie-consent-learn">
          Learn More
        </Link>
      </div>
    </div>
  );
}

export default CookieConsent;
