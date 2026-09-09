// AdminPromoCodes.jsx — manage promo codes like FIRSTBITE: a code the
// customer types at checkout that gives a free cookie when the cart contains
// a qualifying purchase. A code can have several qualifying "tiers" (e.g.
// FIRSTBITE covers both the 4 Pack and the 2 Pack) — each tier is just a
// cookie count + price, matched against the cart, not a specific bundle id,
// so it keeps working even if a bundle later gets renamed.

import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// Standalone (not a helper called inline) since it needs its own "new tier"
// draft state — several tier lists could be open/editing at once. Mirrors
// AdminLocations.jsx's TimeSlotEditor pattern.
function TierEditor({ tiers, onChange }) {
  const [draft, setDraft] = useState({ qualifying_cookie_count: "4", qualifying_price: "14.00", free_cookie_count: "1" });

  function handleAdd() {
    const cookieCount = parseInt(draft.qualifying_cookie_count, 10);
    const price       = parseFloat(draft.qualifying_price);
    const freeCount   = parseInt(draft.free_cookie_count, 10) || 1;
    if (!cookieCount || !price) return;
    onChange([...tiers, { qualifying_cookie_count: cookieCount, qualifying_price: price, free_cookie_count: freeCount }]);
    setDraft({ qualifying_cookie_count: "", qualifying_price: "", free_cookie_count: "1" });
  }

  function handleRemove(index) {
    onChange(tiers.filter((_, i) => i !== index));
  }

  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px" }}>
        {tiers.length === 0 && (
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>No qualifying tiers added yet.</span>
        )}
        {tiers.map((t, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ color: "var(--cream)" }}>
              {t.qualifying_cookie_count} cookies at ${Number(t.qualifying_price).toFixed(2)} → {t.free_cookie_count} free
            </span>
            <button type="button" className="admin-action-btn admin-delete-btn"
              style={{ padding: "2px 10px", fontSize: "0.75rem" }}
              onClick={() => handleRemove(i)}>
              Remove
            </button>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>Cart has</span>
        <input type="number" placeholder="4" value={draft.qualifying_cookie_count}
          style={{ width: "70px" }}
          onChange={e => setDraft(p => ({ ...p, qualifying_cookie_count: e.target.value }))} />
        <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>cookies at $</span>
        <input type="number" step="0.01" placeholder="14.00" value={draft.qualifying_price}
          style={{ width: "90px" }}
          onChange={e => setDraft(p => ({ ...p, qualifying_price: e.target.value }))} />
        <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>→ give</span>
        <input type="number" placeholder="1" value={draft.free_cookie_count}
          style={{ width: "60px" }}
          onChange={e => setDraft(p => ({ ...p, free_cookie_count: e.target.value }))} />
        <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>free</span>
        <button type="button" className="admin-action-btn" onClick={handleAdd}>Add Tier</button>
      </div>
    </div>
  );
}

function AdminPromoCodes({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Promo Codes"; }, []);

  const [adminMsg, setAdminMsg] = useState("");

  const [promoCodes, setPromoCodes]     = useState([]);
  const [editingPromo, setEditingPromo] = useState(null);
  const [deleteConfirmPromo, setDeleteConfirmPromo] = useState(null);
  const today = new Date().toISOString().slice(0, 10);
  const blankPromoForm = {
    code: "", description: "", active: true, first_time_customers_only: true,
    start_date: today, end_date: today, tiers: [],
  };
  const [promoForm, setPromoForm]       = useState(blankPromoForm);
  const [showAddPromoForm, setShowAddPromoForm] = useState(false);

  useEffect(() => { fetchPromoCodes(); }, []);

  function fetchPromoCodes() {
    fetch(`${API}/admin/promo-codes?token=${token}`)
      .then(r => r.json()).then(d => setPromoCodes(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load promo codes. Check your connection and try refreshing."));
  }

  function handlePromoField(f, v) { setPromoForm(p => ({ ...p, [f]: v })); }

  function handleAddPromo(e) {
    e.preventDefault();
    if (promoForm.tiers.length === 0) {
      setAdminMsg("Add at least one qualifying tier — what does the cart need to contain?");
      return;
    }
    fetch(`${API}/admin/promo-codes?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(promoForm),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setPromoForm(blankPromoForm); setShowAddPromoForm(false); fetchPromoCodes();
    })
      .catch(() => setAdminMsg("Could not add the promo code. Please try again."));
  }

  function startEditingPromo(promo) {
    setEditingPromo(promo.id);
    setPromoForm({
      code: promo.code, description: promo.description || "",
      active: promo.active, first_time_customers_only: promo.first_time_customers_only,
      start_date: promo.start_date, end_date: promo.end_date,
      tiers: promo.tiers.map(t => ({
        qualifying_cookie_count: t.qualifying_cookie_count,
        qualifying_price: t.qualifying_price,
        free_cookie_count: t.free_cookie_count,
      })),
    });
    setShowAddPromoForm(false);
  }

  function handleEditPromo(e) {
    e.preventDefault();
    if (promoForm.tiers.length === 0) {
      setAdminMsg("Add at least one qualifying tier — what does the cart need to contain?");
      return;
    }
    fetch(`${API}/admin/promo-codes/${editingPromo}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(promoForm),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingPromo(null); setPromoForm(blankPromoForm); fetchPromoCodes();
    })
      .catch(() => setAdminMsg("Could not save changes. Please try again."));
  }

  function handleToggleActive(promo) {
    fetch(`${API}/admin/promo-codes/${promo.id}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: promo.code, description: promo.description, active: !promo.active,
        first_time_customers_only: promo.first_time_customers_only,
        start_date: promo.start_date, end_date: promo.end_date,
        tiers: promo.tiers.map(t => ({
          qualifying_cookie_count: t.qualifying_cookie_count,
          qualifying_price: t.qualifying_price,
          free_cookie_count: t.free_cookie_count,
        })),
      }),
    }).then(r => r.json()).then(d => { if (!d.error) { showToast(d.message); fetchPromoCodes(); } else { setAdminMsg(d.error); } })
      .catch(() => setAdminMsg("Could not update the promo code. Please try again."));
  }

  function handleDeletePromo(id) {
    if (deleteConfirmPromo !== id) {
      setDeleteConfirmPromo(id);
      return;
    }
    fetch(`${API}/admin/promo-codes/${id}?token=${token}`, { method: "DELETE" })
      .then(r => r.json()).then(d => {
        if (d.error) { setAdminMsg(d.error); return; }
        showToast(d.message); setDeleteConfirmPromo(null);
        setPromoCodes(p => p.filter(pc => pc.id !== id));
      })
      .catch(() => { setDeleteConfirmPromo(null); setAdminMsg("Could not delete the promo code. Please try again."); });
  }

  function PromoFormFields() {
    return (
      <div className="form-grid">
        <div className="field-wrapper"><label>Code</label>
          <input type="text" placeholder="e.g. FIRSTBITE" value={promoForm.code}
            onChange={e => handlePromoField("code", e.target.value)} required /></div>
        <div className="field-wrapper full-width"><label>Description (admin note, optional)</label>
          <input type="text" placeholder="e.g. First-time customer free cookie promo" value={promoForm.description}
            onChange={e => handlePromoField("description", e.target.value)} /></div>
        <div className="field-wrapper"><label>Start Date</label>
          <input type="date" className="admin-datetime-input" value={promoForm.start_date}
            onChange={e => handlePromoField("start_date", e.target.value)} required /></div>
        <div className="field-wrapper"><label>End Date</label>
          <input type="date" className="admin-datetime-input" value={promoForm.end_date}
            onChange={e => handlePromoField("end_date", e.target.value)} required /></div>
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>Active</label>
          <input type="checkbox" checked={promoForm.active}
            onChange={e => handlePromoField("active", e.target.checked)}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {promoForm.active ? "Customers can use this code" : "Disabled — rejected at checkout"}
          </span>
        </div>
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>First-time customers only</label>
          <input type="checkbox" checked={promoForm.first_time_customers_only}
            onChange={e => handlePromoField("first_time_customers_only", e.target.checked)}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {promoForm.first_time_customers_only
              ? "Blocked for accounts with a prior completed/paid order"
              : "Anyone can use this code, repeat customers included"}
          </span>
        </div>
        <div className="field-wrapper full-width">
          <label>Qualifying purchases</label>
          <TierEditor tiers={promoForm.tiers} onChange={tiers => handlePromoField("tiers", tiers)} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ margin: 0 }}>Promo Codes</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "8px" }}>
        Codes customers can enter at checkout for a free cookie, like FIRSTBITE. Add one or more qualifying tiers —
        e.g. "4 cookies at $14 → 1 free" and "2 cookies at $7 → 1 free" — so the same code can cover several bundles.
      </p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
        <h2 style={{ color: "var(--gold)", margin: 0 }}>Codes</h2>
        <button className="admin-action-btn"
          onClick={() => { setShowAddPromoForm(p => !p); setEditingPromo(null); setPromoForm(blankPromoForm); }}>
          {showAddPromoForm ? "Cancel" : "+ Add New Code"}
        </button>
      </div>

      {showAddPromoForm && (
        <div className="admin-cookie-panel">
          <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>New Promo Code</h3>
          <form className="admin-cookie-form" onSubmit={handleAddPromo}>
            {PromoFormFields()}
            <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
              <button type="submit">Add Code</button>
              <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                onClick={() => { setShowAddPromoForm(false); setPromoForm(blankPromoForm); }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {promoCodes.length === 0 ? <p>No promo codes yet.</p> : (
        promoCodes.map(promo => (
          <div key={promo.id}>
            {editingPromo === promo.id ? (
              <div className="admin-cookie-panel">
                <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing: {promo.code}</h3>
                <form className="admin-cookie-form" onSubmit={handleEditPromo}>
                  {PromoFormFields()}
                  <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                    <button type="submit">Save Changes</button>
                    <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                      onClick={() => { setEditingPromo(null); setPromoForm(blankPromoForm); }}>Cancel</button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="cart-item admin-cookie-row">
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                  <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                    {promo.code}
                    {promo.active
                      ? <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "#4caf70" }}>Active</span>
                      : <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "var(--muted)" }}>Disabled</span>}
                    {promo.first_time_customers_only && (
                      <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "var(--gold)" }}>First-time only</span>
                    )}
                  </span>
                  {promo.description && (
                    <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>{promo.description}</span>
                  )}
                  <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                    {promo.start_date} – {promo.end_date}
                  </span>
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem" }}>
                    {promo.tiers.map((t, i) => (
                      <span key={i}>
                        {i > 0 && " · "}
                        {t.qualifying_cookie_count} cookies (${Number(t.qualifying_price).toFixed(2)}) → {t.free_cookie_count} free
                      </span>
                    ))}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button className="admin-action-btn" onClick={() => handleToggleActive(promo)}>
                    {promo.active ? "Disable" : "Enable"}
                  </button>
                  <button className="admin-action-btn" onClick={() => startEditingPromo(promo)}>Edit</button>
                  <button className="admin-action-btn admin-delete-btn" onClick={() => handleDeletePromo(promo.id)}>
                    {deleteConfirmPromo === promo.id ? `Sure? Delete ${promo.code}?` : "Delete"}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))
      )}

      {adminMsg && <p className="confirmation" style={{ marginTop: "20px" }}>{adminMsg}</p>}
    </div>
  );
}

export default AdminPromoCodes;
