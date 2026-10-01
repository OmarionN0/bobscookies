// InstallPrompt — shows a custom "Add to Home Screen" banner after
// the user has visited the site 3 times.
//
// Stores:
//   bobscookies-visit-count   — number of page loads
//   bobscookies-install-dismissed — true if user clicked Dismiss
//
// The browser fires the "beforeinstallprompt" event when it decides
// the site is installable. We capture it, prevent the default prompt,
// and show our own branded banner instead.

import { useState, useEffect } from "react";

function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [visible, setVisible]               = useState(false);

  useEffect(() => {
    // Don't show the banner if the user already dismissed it
    const dismissed = localStorage.getItem("bobscookies-install-dismissed") === "true";
    if (dismissed) return;

    // Increment visit count each time the component mounts (= each page load)
    const prev  = parseInt(localStorage.getItem("bobscookies-visit-count") || "0", 10);
    const count = prev + 1;
    localStorage.setItem("bobscookies-visit-count", String(count));

    // Capture the browser's install prompt so we can trigger it ourselves
    function handleBeforeInstall(e) {
      e.preventDefault();         // stop the browser's default mini-info-bar
      setDeferredPrompt(e);       // save it for later

      // Show our custom banner on the 3rd visit and beyond
      if (count >= 3) setVisible(true);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    // If the app is already installed, hide the banner
    window.addEventListener("appinstalled", () => setVisible(false));

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);


  function handleInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(() => {
      setDeferredPrompt(null);
      setVisible(false);
    });
  }

  function handleDismiss() {
    setVisible(false);
    localStorage.setItem("bobscookies-install-dismissed", "true");
  }


  if (!visible) return null;

  return (
    <div className="install-banner" role="complementary" aria-label="Install app">
      <div className="install-banner-content">
        <img src="/images/brand/bobs-cookie.png" alt="" className="install-banner-icon" />
        <p className="install-banner-text">
          Add Bob's Cookies to your home screen for faster ordering!
        </p>
      </div>
      <div className="install-banner-actions">
        <button className="install-btn-primary" onClick={handleInstall}>
          Install App
        </button>
        <button className="install-btn-dismiss" onClick={handleDismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}

export default InstallPrompt;
