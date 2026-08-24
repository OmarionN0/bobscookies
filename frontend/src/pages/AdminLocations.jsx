// AdminLocations.jsx — admin-managed pickup/delivery locations. Customers
// pick one of the active locations at checkout alongside the existing
// pickup date/time-slot selection (see Order.jsx). "Deliver to one place"
// is just a location like any other — no separate delivery-specific code.
//
// Each location can either use the shared default time slots (set on the
// Pickup Settings page) or its own custom hours — for an admin who can't
// be everywhere at once and needs different windows per spot.

import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const HOUR_OPTIONS   = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTE_OPTIONS = ["00", "15", "30", "45"];

function AdminLocations({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Locations"; }, []);

  const [adminMsg, setAdminMsg] = useState("");

  const [locations, setLocations]         = useState([]);
  const [editingLocation, setEditingLocation] = useState(null);
  const [deleteConfirmLocation, setDeleteConfirmLocation] = useState(null);
  const blankLocationForm = {
    name: "", address: "", notes: "", is_active: true,
    useCustomSlots: false, timeSlots: [], // [{start:"13:00", end:"14:00"}]
  };
  const [locationForm, setLocationForm]   = useState(blankLocationForm);
  const [showAddLocationForm, setShowAddLocationForm] = useState(false);
  // Structured "Add Slot" inputs for the custom-hours editor — same pattern
  // as AdminPickupSettings.jsx's default-slot picker.
  const [newSlot, setNewSlot] = useState({
    startHour: "1", startMinute: "00", startMeridiem: "PM",
    endHour: "2",   endMinute: "00",   endMeridiem: "PM",
  });

  useEffect(() => { fetchLocations(); }, []);

  function fetchLocations() {
    fetch(`${API}/admin/locations?token=${token}`)
      .then(r => r.json()).then(d => setLocations(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load locations. Check your connection and try refreshing."));
  }

  function handleLocationField(f, v) { setLocationForm(p => ({ ...p, [f]: v })); }

  // hour(1-12) + minute + AM/PM -> 24h "HH:MM", matching main.py's format.
  function to24h(hour12, minute, meridiem) {
    let h = parseInt(hour12, 10) % 12;
    if (meridiem === "PM") h += 12;
    return `${String(h).padStart(2, "0")}:${minute}`;
  }

  function slotDisplayLabel(slot) {
    const [sh, sm] = slot.start.split(":").map(Number);
    const [eh, em] = slot.end.split(":").map(Number);
    const fmt = (h, m) => {
      const mer = h < 12 ? "AM" : "PM";
      const h12 = h % 12 || 12;
      return `${h12}:${String(m).padStart(2, "0")} ${mer}`;
    };
    return `${fmt(sh, sm)} - ${fmt(eh, em)}`;
  }

  function handleAddSlot() {
    const start = to24h(newSlot.startHour, newSlot.startMinute, newSlot.startMeridiem);
    const end   = to24h(newSlot.endHour, newSlot.endMinute, newSlot.endMeridiem);
    if (end <= start) {
      setAdminMsg("Slot end time must be after the start time.");
      return;
    }
    if (locationForm.timeSlots.some(s => s.start === start)) return; // already added
    setLocationForm(p => ({
      ...p,
      timeSlots: [...p.timeSlots, { start, end }].sort((a, b) => a.start.localeCompare(b.start)),
    }));
  }

  function handleRemoveSlot(start) {
    setLocationForm(p => ({ ...p, timeSlots: p.timeSlots.filter(s => s.start !== start) }));
  }

  // useCustomSlots off (or no slots added) -> time_slots: null, meaning
  // "use the shared default" — matches how the backend treats a falsy list.
  function buildLocationPayload() {
    return {
      name: locationForm.name, address: locationForm.address, notes: locationForm.notes,
      is_active: locationForm.is_active,
      time_slots: locationForm.useCustomSlots ? locationForm.timeSlots : null,
    };
  }

  function handleAddLocation(e) {
    e.preventDefault();
    if (locationForm.useCustomSlots && locationForm.timeSlots.length === 0) {
      setAdminMsg("Add at least one custom time slot, or turn off custom hours to use the default.");
      return;
    }
    fetch(`${API}/admin/locations?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildLocationPayload()),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setLocationForm(blankLocationForm); setShowAddLocationForm(false); fetchLocations();
    })
      .catch(() => setAdminMsg("Could not add the location. Please try again."));
  }

  function startEditingLocation(location) {
    setEditingLocation(location.id);
    setLocationForm({
      name: location.name, address: location.address, notes: location.notes || "",
      is_active: location.is_active,
      useCustomSlots: Boolean(location.time_slots && location.time_slots.length),
      timeSlots: (location.time_slots || []).map(s => ({ start: s.start, end: s.end })),
    });
    setShowAddLocationForm(false);
  }

  function handleEditLocation(e) {
    e.preventDefault();
    if (locationForm.useCustomSlots && locationForm.timeSlots.length === 0) {
      setAdminMsg("Add at least one custom time slot, or turn off custom hours to use the default.");
      return;
    }
    fetch(`${API}/admin/locations/${editingLocation}?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildLocationPayload()),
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

        {/* ── Custom hours for this location ── */}
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px", marginTop: "8px" }}>
          <label style={{ marginBottom: 0 }}>Custom Hours</label>
          <input type="checkbox" checked={locationForm.useCustomSlots}
            onChange={e => handleLocationField("useCustomSlots", e.target.checked)}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {locationForm.useCustomSlots
              ? "This location has its own pickup times"
              : "Uses the default pickup times (set on Pickup Settings) — same as all other locations without custom hours"}
          </span>
        </div>

        {locationForm.useCustomSlots && (
          <div className="field-wrapper full-width">
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px" }}>
              {locationForm.timeSlots.length === 0 && (
                <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>No custom slots added yet.</span>
              )}
              {locationForm.timeSlots.map(slot => (
                <div key={slot.start} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ color: "var(--cream)" }}>{slotDisplayLabel(slot)}</span>
                  <button type="button" className="admin-action-btn admin-delete-btn"
                    style={{ padding: "2px 10px", fontSize: "0.75rem" }}
                    onClick={() => handleRemoveSlot(slot.start)}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>From</span>
              <select className="status-select" value={newSlot.startHour}
                onChange={e => setNewSlot(p => ({ ...p, startHour: e.target.value }))}>
                {HOUR_OPTIONS.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
              <select className="status-select" value={newSlot.startMinute}
                onChange={e => setNewSlot(p => ({ ...p, startMinute: e.target.value }))}>
                {MINUTE_OPTIONS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
              <select className="status-select" value={newSlot.startMeridiem}
                onChange={e => setNewSlot(p => ({ ...p, startMeridiem: e.target.value }))}>
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
              <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>to</span>
              <select className="status-select" value={newSlot.endHour}
                onChange={e => setNewSlot(p => ({ ...p, endHour: e.target.value }))}>
                {HOUR_OPTIONS.map(h => <option key={h} value={h}>{h}</option>)}
              </select>
              <select className="status-select" value={newSlot.endMinute}
                onChange={e => setNewSlot(p => ({ ...p, endMinute: e.target.value }))}>
                {MINUTE_OPTIONS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
              <select className="status-select" value={newSlot.endMeridiem}
                onChange={e => setNewSlot(p => ({ ...p, endMeridiem: e.target.value }))}>
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
              <button type="button" className="admin-action-btn" onClick={handleAddSlot}>Add Slot</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ margin: 0 }}>Locations</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "8px" }}>
        Customers pick one of your active locations at checkout, on the pickup date set on the Pickup Settings page.
        Give a location its own hours if you can't be there for the default window.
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
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem" }}>
                    {location.time_slots && location.time_slots.length > 0
                      ? `🕐 Custom hours: ${location.time_slots.map(s => s.label).join(", ")}`
                      : "🕐 Uses default hours"}
                  </span>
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
