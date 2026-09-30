// AllergenWarning — modal popup that warns customers about allergens.
//
// Modes:
//   "first-visit" — shows once per browser on first site load.
//                   "Do not show again" checkbox stores preference in localStorage.
//                   Escape key dismisses it.
//
//   "pre-order"   — shows on the /order page regardless of previous acknowledgment.
//                   Rendered as an inline banner with a required checkbox.
//                   onConfirm is called when box is checked.

import { useState, useEffect } from "react";
import Icon from "./Icon";

function AllergenWarning({ mode = "first-visit", onDismiss, onConfirm }) {

  const [doNotShow, setDoNotShow]   = useState(false);
  const [confirmed, setConfirmed]   = useState(false);

  // ── Escape key closes the first-visit modal ─────────────────────────────────
  useEffect(() => {
    if (mode !== "first-visit") return;
    function handleEsc(e) {
      if (e.key === "Escape") handleDismiss();
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [doNotShow]);

  function handleDismiss() {
    if (doNotShow) {
      localStorage.setItem("bobscookies-allergen-acknowledged", "true");
    }
    if (onDismiss) onDismiss();
  }

  function handleConfirmChange(checked) {
    setConfirmed(checked);
    if (onConfirm) onConfirm(checked);
  }


  // ── Pre-order inline banner ─────────────────────────────────────────────────
  if (mode === "pre-order") {
    return (
      <div className="allergen-inline-banner">
        <span className="allergen-inline-icon"><Icon name="alert-triangle" size={20} /></span>
        <div className="allergen-inline-content">
          <p className="allergen-inline-text">
            Please confirm you have reviewed all allergen information before placing your order.
            Our cookies are made in a home kitchen that processes
            Wheat, Eggs, Dairy, Soy and Tree Nuts.
          </p>
          <label className="allergen-checkbox-row">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={e => handleConfirmChange(e.target.checked)}
            />
            <span>I confirm I have reviewed allergen information</span>
          </label>
        </div>
      </div>
    );
  }


  // ── First-visit blocking modal ──────────────────────────────────────────────
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="allergen-title">
      {/* Clicking the overlay background dismisses the modal */}
      <div className="modal-backdrop" onClick={handleDismiss} />

      <div className="allergen-modal">
        <span className="allergen-modal-icon"><Icon name="alert-triangle" size={26} /></span>
        <h2 id="allergen-title">Allergen Warning</h2>

        <p className="allergen-modal-body">
          Our cookies are made in a home kitchen that processes:
        </p>

        <ul className="allergen-list">
          <li>Wheat</li>
          <li>Eggs</li>
          <li>Dairy</li>
          <li>Soy</li>
          <li>Tree Nuts</li>
        </ul>

        <p className="allergen-modal-body">
          We cannot guarantee an allergen free environment.
          Please review allergen information on each product before ordering.
        </p>

        {/* Optional "do not show again" preference */}
        <label className="allergen-checkbox-row">
          <input
            type="checkbox"
            checked={doNotShow}
            onChange={e => setDoNotShow(e.target.checked)}
          />
          <span>Do not show this again</span>
        </label>

        <button className="allergen-dismiss-btn" onClick={handleDismiss}>
          I Understand, Continue
        </button>
      </div>
    </div>
  );
}

export default AllergenWarning;
