// AdminLocations.jsx — admin-managed pickup/delivery locations. Customers
// pick one of the active locations at checkout alongside the existing
// pickup date/time-slot selection (see Order.jsx). "Deliver to one place"
// is just a location like any other — no separate delivery-specific code.

import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminLocations({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Locations"; }, []);

  const [adminMsg, setAdminMsg] = useState("");

  const [locations, setLocations]         = useState([]);
  const [editingLocation, setEditingLocation] = useState(null);
  const [deleteConfirmLocation, setDeleteConfirmLocation] = useState(null);
  const blankLocationForm = { name: "", address: "", notes: "", is_active: true };
  const [locationForm, setLocationForm]   = useState(blankLocationForm);
  const [showAddLocationForm, setShowAddLocationForm] = useState(false);

  useEffect(() => { fetchLocations(); }, []);

  function fetchLocations() {
    fetch(`${API}/admin/locations?token=${token}`)
      .then(r => r.json()).then(d => setLocations(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load locations. Check your connection and try refreshing."));
  }

  function handleLocationField(f, v) { setLocationForm(p => ({ ...p, [f]: v })); }

  function handleAddLocation(e) {
    e.preventDefault();
    fetch(`${API}/admin/locations?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(locationForm),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setLocationForm(blankLocationForm); setShowAddLocationForm(false); fetchLocations();
    })
      .catch(() => setAdminMsg("Could not add the location. Please try again."));
  }

  function startEditingLocation(location) {
    setEditingLocation(location.id);
    setLocationForm({ name: location.name, address: location.address,
      notes: location.notes || "", is_active: location.is_active });
    setShowAddLocationForm(false);
  }

  function handleEditLocation(e) {
    e.preventDefault();
    fetch(`${API}/admin/locations/${editingLocation}?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(locationForm),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingLocation(null); setLocationForm(blankLocationForm); fetchLocations();
    })
      .catch(() => setAdminMsg("Could not save changes. Please try again."));
  }

  function handleToggleLocationActive(location) {
    fetch(`${API}/admin/locations/${location.id}?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !location.is_active }),
    }).then(r => r.json()).then(d => { if (!d.error) { showToast(d.message); fetchLocations(); } else { setAdminMsg(d.error); } })
      .catch(() => setAdminMsg("Could not update the location. Please try again."));
  }

  function handleDeleteLocation(id) {
    if (deleteConfirmLocation !== id) {
      setDeleteConfirmLocation(id);
      return;
    }
    fetch(`${API}/admin/locations/${id}?token=${token}`, { method: "DELETE" })
      .then(r => r.json()).then(d => {
        if (d.error) { setAdminMsg(d.error); return; }
        showToast(d.message); setDeleteConfirmLocation(null);
        setLocations(p => p.filter(l => l.id !== id));
      })
      .catch(() => { setDeleteConfirmLocation(null); setAdminMsg("Could not delete the location. Please try again."); });
  }

  function LocationFormFields() {
    return (
      <div className="form-grid">
        <div className="field-wrapper"><label>Location Name</label>
          <input type="text" placeholder="e.g. Cole Building" value={locationForm.name}
            onChange={e => handleLocationField("name", e.target.value)} required /></div>
        <div className="field-wrapper"><label>Address</label>
          <input type="text" placeholder="e.g. 75 B S Montgomery St, Starkville, MS" value={locationForm.address}
            onChange={e => handleLocationField("address", e.target.value)} required /></div>
        <div className="field-wrapper full-width"><label>Notes (optional)</label>
          <input type="text" placeholder="e.g. campus gate, leave with front desk" value={locationForm.notes}
            onChange={e => handleLocationField("notes", e.target.value)} /></div>
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>Active</label>
          <input type="checkbox" checked={locationForm.is_active}
            onChange={e => handleLocationField("is_active", e.target.checked)}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {locationForm.is_active ? "Selectable at checkout" : "Hidden from the order form"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ margin: 0 }}>Locations</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "8px" }}>
        Customers pick one of your active locations at checkout, alongside the pickup date/time set on the Pickup Settings page.
      </p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
        <h2 style={{ color: "var(--gold)", margin: 0 }}>Pickup / Delivery Locations</h2>
        <button className="admin-action-btn"
          onClick={() => { setShowAddLocationForm(p => !p); setEditingLocation(null); setLocationForm(blankLocationForm); }}>
          {showAddLocationForm ? "Cancel" : "+ Add New Location"}
        </button>
      </div>

      {showAddLocationForm && (
        <div className="admin-cookie-panel">
          <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>New Location</h3>
          <form className="admin-cookie-form" onSubmit={handleAddLocation}>
            {LocationFormFields()}
            <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
              <button type="submit">Add Location</button>
              <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                onClick={() => { setShowAddLocationForm(false); setLocationForm(blankLocationForm); }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {locations.length === 0 ? <p>No locations yet — add one so customers can check out.</p> : (
        locations.map(location => (
          <div key={location.id}>
            {editingLocation === location.id ? (
              <div className="admin-cookie-panel">
                <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing: {location.name}</h3>
                <form className="admin-cookie-form" onSubmit={handleEditLocation}>
                  {LocationFormFields()}
                  <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                    <button type="submit">Save Changes</button>
                    <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                      onClick={() => { setEditingLocation(null); setLocationForm(blankLocationForm); }}>Cancel</button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="cart-item admin-cookie-row">
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                  <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                    {location.name}
                    {location.is_active
                      ? <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "#4caf70" }}>Active</span>
                      : <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "var(--muted)" }}>Hidden</span>}
                  </span>
                  <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>{location.address}</span>
                  {location.notes && (
                    <span style={{ color: "var(--muted)", fontSize: "0.78rem", fontStyle: "italic" }}>{location.notes}</span>
                  )}
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button className="admin-action-btn" onClick={() => handleToggleLocationActive(location)}>
                    {location.is_active ? "Hide" : "Show"}
                  </button>
                  <button className="admin-action-btn" onClick={() => startEditingLocation(location)}>Edit</button>
                  <button className="admin-action-btn admin-delete-btn" onClick={() => handleDeleteLocation(location.id)}>
                    {deleteConfirmLocation === location.id ? `Sure? Delete ${location.name}?` : "Delete"}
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

export default AdminLocations;
