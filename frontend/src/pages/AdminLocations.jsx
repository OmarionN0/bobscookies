// AdminLocations.jsx — admin-managed pickup/delivery locations. Customers
// pick one of the active locations at checkout alongside the existing
// pickup date/time-slot selection (see Order.jsx). "Deliver to one place"
// is just a location like any other — no separate delivery-specific code.
//
// Two independent, tiered overrides per location:
//  - Custom Hours: this location's own time_slots, or the shared default
//    (Pickup Settings) if it doesn't have any.
//  - Manage Dates: this location's own pickup dates (each optionally with
//    ITS OWN time slots, falling back to the location's Custom Hours,
//    which falls back to the shared default) — or the single shared
//    global next_pickup_date if this location has no dates of its own.
// An admin who can't be everywhere at once can give any location its own
// hours, its own dates, both, or neither.

import { useState, useEffect } from "react";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const HOUR_OPTIONS   = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTE_OPTIONS = ["00", "15", "30", "45"];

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

// Standalone (not a helper function called inline) since it needs its own
// "new slot" draft state — several of these can be open at once (the
// location form plus any date being edited), each independent.
function TimeSlotEditor({ slots, onChange, onError }) {
  const [newSlot, setNewSlot] = useState({
    startHour: "1", startMinute: "00", startMeridiem: "PM",
    endHour: "2",   endMinute: "00",   endMeridiem: "PM",
  });

  function handleAdd() {
    const start = to24h(newSlot.startHour, newSlot.startMinute, newSlot.startMeridiem);
    const end   = to24h(newSlot.endHour, newSlot.endMinute, newSlot.endMeridiem);
    if (end <= start) {
      if (onError) onError("Slot end time must be after the start time.");
      return;
    }
    if (slots.some(s => s.start === start)) return; // already added
    onChange([...slots, { start, end }].sort((a, b) => a.start.localeCompare(b.start)));
  }

  function handleRemove(start) {
    onChange(slots.filter(s => s.start !== start));
  }

  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px" }}>
        {slots.length === 0 && (
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>No custom slots added yet.</span>
        )}
        {slots.map(slot => (
          <div key={slot.start} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ color: "var(--cream)" }}>{slotDisplayLabel(slot)}</span>
            <button type="button" className="admin-action-btn admin-delete-btn"
              style={{ padding: "2px 10px", fontSize: "0.75rem" }}
              onClick={() => handleRemove(slot.start)}>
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
        <button type="button" className="admin-action-btn" onClick={handleAdd}>Add Slot</button>
      </div>
    </div>
  );
}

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

  // ── Manage Dates (per location) ─────────────────────────────────────────────
  const [expandedDatesFor, setExpandedDatesFor] = useState(null); // location id, or null
  const [locationDates, setLocationDates]       = useState([]);
  const [datesLoading, setDatesLoading]         = useState(false);
  // pickup_dates is the add form's multi-date list; pickup_date is the edit form's single date.
  const blankDateForm = { pickup_date: "", pickup_dates: [], is_active: true, useCustomSlots: false, timeSlots: [] };
  const [dateForm, setDateForm]           = useState(blankDateForm);
  const [showAddDateForm, setShowAddDateForm] = useState(false);
  const [editingDateId, setEditingDateId] = useState(null);
  const [deleteConfirmDate, setDeleteConfirmDate] = useState(null);

  useEffect(() => { fetchLocations(); }, []);

  function fetchLocations() {
    fetch(`${API}/admin/locations?token=${token}`)
      .then(r => r.json()).then(d => setLocations(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load locations. Check your connection and try refreshing."));
  }

  function handleLocationField(f, v) { setLocationForm(p => ({ ...p, [f]: v })); }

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
        if (expandedDatesFor === id) setExpandedDatesFor(null);
      })
      .catch(() => { setDeleteConfirmLocation(null); setAdminMsg("Could not delete the location. Please try again."); });
  }

  // ── Manage Dates handlers ───────────────────────────────────────────────────
  function toggleManageDates(location) {
    if (expandedDatesFor === location.id) {
      setExpandedDatesFor(null);
      return;
    }
    setExpandedDatesFor(location.id);
    setShowAddDateForm(false);
    setEditingDateId(null);
    setDateForm(blankDateForm);
    fetchLocationDates(location.id);
  }

  function fetchLocationDates(locationId) {
    setDatesLoading(true);
    fetch(`${API}/admin/locations/${locationId}/dates?token=${token}`)
      .then(r => r.json())
      .then(d => { setLocationDates(Array.isArray(d) ? d : []); setDatesLoading(false); })
      .catch(() => { setAdminMsg("Could not load dates. Check your connection and try refreshing."); setDatesLoading(false); });
  }

  function buildDatePayload() {
    return {
      pickup_date: dateForm.pickup_date, is_active: dateForm.is_active,
      time_slots: dateForm.useCustomSlots ? dateForm.timeSlots : null,
    };
  }

  function handleAddDate(e) {
    e.preventDefault();
    if (dateForm.pickup_dates.length === 0) {
      setAdminMsg("Pick at least one date to add.");
      return;
    }
    if (dateForm.useCustomSlots && dateForm.timeSlots.length === 0) {
      setAdminMsg("Add at least one custom time slot for these dates, or turn off custom hours to use the location's hours.");
      return;
    }
    fetch(`${API}/admin/locations/${expandedDatesFor}/dates/bulk?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pickup_dates: dateForm.pickup_dates, is_active: dateForm.is_active,
        time_slots: dateForm.useCustomSlots ? dateForm.timeSlots : null,
      }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setDateForm(blankDateForm); setShowAddDateForm(false); fetchLocationDates(expandedDatesFor);
    })
      .catch(() => setAdminMsg("Could not add the dates. Please try again."));
  }

  function startEditingDate(date) {
    setEditingDateId(date.id);
    setDateForm({
      pickup_date: date.pickup_date, pickup_dates: [], is_active: date.is_active,
      useCustomSlots: Boolean(date.time_slots && date.time_slots.length),
      timeSlots: (date.time_slots || []).map(s => ({ start: s.start, end: s.end })),
    });
    setShowAddDateForm(false);
  }

  function handleEditDate(e) {
    e.preventDefault();
    if (dateForm.useCustomSlots && dateForm.timeSlots.length === 0) {
      setAdminMsg("Add at least one custom time slot for this date, or turn off custom hours to use the location's hours.");
      return;
    }
    fetch(`${API}/admin/locations/${expandedDatesFor}/dates/${editingDateId}?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildDatePayload()),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingDateId(null); setDateForm(blankDateForm); fetchLocationDates(expandedDatesFor);
    })
      .catch(() => setAdminMsg("Could not save changes. Please try again."));
  }

  function handleToggleDateActive(date) {
    fetch(`${API}/admin/locations/${expandedDatesFor}/dates/${date.id}?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !date.is_active }),
    }).then(r => r.json()).then(d => { if (!d.error) { showToast(d.message); fetchLocationDates(expandedDatesFor); } else { setAdminMsg(d.error); } })
      .catch(() => setAdminMsg("Could not update the date. Please try again."));
  }

  function handleDeleteDate(id) {
    if (deleteConfirmDate !== id) {
      setDeleteConfirmDate(id);
      return;
    }
    fetch(`${API}/admin/locations/${expandedDatesFor}/dates/${id}?token=${token}`, { method: "DELETE" })
      .then(r => r.json()).then(d => {
        if (d.error) { setAdminMsg(d.error); return; }
        showToast(d.message); setDeleteConfirmDate(null);
        setLocationDates(p => p.filter(dt => dt.id !== id));
      })
      .catch(() => { setDeleteConfirmDate(null); setAdminMsg("Could not delete the date. Please try again."); });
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
            <TimeSlotEditor
              slots={locationForm.timeSlots}
              onChange={slots => handleLocationField("timeSlots", slots)}
              onError={setAdminMsg}
            />
          </div>
        )}
      </div>
    );
  }

  // Add form: each date picked is appended to pickup_dates (shown as removable
  // chips) and the input resets, so several dates go in one after another.
  function addPickedDate(value) {
    if (!value) return;
    setDateForm(p => p.pickup_dates.includes(value)
      ? p
      : { ...p, pickup_dates: [...p.pickup_dates, value].sort() });
  }

  function removePickedDate(value) {
    setDateForm(p => ({ ...p, pickup_dates: p.pickup_dates.filter(d => d !== value) }));
  }

  function DateFormFields({ multi = false } = {}) {
    const plural = multi && dateForm.pickup_dates.length !== 1;
    return (
      <div className="form-grid">
        {multi ? (
          <div className="field-wrapper full-width"><label>Pickup Dates</label>
            <input type="date" className="admin-datetime-input" value=""
              min={new Date().toLocaleDateString("en-CA")}
              onChange={e => addPickedDate(e.target.value)} />
            <span style={{ color: "var(--muted)", fontSize: "0.78rem", marginTop: "4px" }}>
              Pick a date to add it to the list. Pick as many as you need; they all share the settings below.
            </span>
            {dateForm.pickup_dates.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "10px" }}>
                {dateForm.pickup_dates.map(d => (
                  <span key={d} style={{
                    display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px",
                    borderRadius: "999px", border: "1px solid rgba(201,150,58,0.35)",
                    color: "var(--cream)", fontSize: "0.85rem",
                  }}>
                    {d}
                    <button type="button" aria-label={`Remove ${d}`} onClick={() => removePickedDate(d)}
                      style={{ background: "transparent", border: "none", color: "var(--muted)", padding: 0, cursor: "pointer", lineHeight: 1 }}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="field-wrapper"><label>Pickup Date</label>
            <input type="date" className="admin-datetime-input" value={dateForm.pickup_date}
              onChange={e => setDateForm(p => ({ ...p, pickup_date: e.target.value }))} required /></div>
        )}
        <div className="field-wrapper" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>Active</label>
          <input type="checkbox" checked={dateForm.is_active}
            onChange={e => setDateForm(p => ({ ...p, is_active: e.target.checked }))}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {dateForm.is_active ? "Selectable at checkout" : "Hidden from the order form"}
          </span>
        </div>
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>Custom Hours for {plural ? "these dates" : "this date"}</label>
          <input type="checkbox" checked={dateForm.useCustomSlots}
            onChange={e => setDateForm(p => ({ ...p, useCustomSlots: e.target.checked }))}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {dateForm.useCustomSlots
              ? (plural ? "These dates have their own pickup times" : "This date has its own pickup times")
              : "Uses this location's hours (or the shared default, if this location doesn't have custom hours either)"}
          </span>
        </div>
        {dateForm.useCustomSlots && (
          <div className="field-wrapper full-width">
            <TimeSlotEditor
              slots={dateForm.timeSlots}
              onChange={slots => setDateForm(p => ({ ...p, timeSlots: slots }))}
              onError={setAdminMsg}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ margin: 0 }}>Locations</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "8px" }}>
        Customers pick one of your active locations at checkout. Give a location its own hours if you can't be there
        for the default window, or its own dates if it doesn't run on the shared schedule at all.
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
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Icon name="clock" size={12} />
                    {location.time_slots && location.time_slots.length > 0
                      ? `Custom hours: ${location.time_slots.map(s => s.label).join(", ")}`
                      : "Uses default hours"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button className="admin-action-btn" onClick={() => toggleManageDates(location)}>
                    {expandedDatesFor === location.id ? "Hide Dates" : "Manage Dates"}
                  </button>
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

            {/* ── Manage Dates panel ── */}
            {expandedDatesFor === location.id && (
              <div className="admin-cookie-panel" style={{ marginTop: "-4px", marginBottom: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                  <h3 style={{ color: "var(--gold-light)", margin: 0 }}>Dates for {location.name}</h3>
                  <button className="admin-action-btn" type="button"
                    onClick={() => { setShowAddDateForm(p => !p); setEditingDateId(null); setDateForm(blankDateForm); }}>
                    {showAddDateForm ? "Cancel" : "+ Add Dates"}
                  </button>
                </div>
                <p style={{ color: "var(--muted)", fontSize: "0.82rem", marginBottom: "12px" }}>
                  {locationDates.filter(d => d.is_active).length === 0
                    ? "No active dates — this location currently falls back to the shared global pickup date."
                    : "This location only offers the active dates below — the shared global date is ignored while any exist."}
                </p>

                {showAddDateForm && (
                  <form className="admin-cookie-form" onSubmit={handleAddDate} style={{ marginBottom: "16px" }}>
                    {DateFormFields({ multi: true })}
                    <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                      <button type="submit" disabled={dateForm.pickup_dates.length === 0}>
                        {dateForm.pickup_dates.length > 1 ? `Add ${dateForm.pickup_dates.length} Dates` : "Add Date"}
                      </button>
                      <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                        onClick={() => { setShowAddDateForm(false); setDateForm(blankDateForm); }}>Cancel</button>
                    </div>
                  </form>
                )}

                {datesLoading ? (
                  <p style={{ color: "var(--muted)" }}>Loading dates...</p>
                ) : locationDates.length === 0 ? (
                  <p style={{ color: "var(--muted)", fontSize: "0.85rem" }}>No dates added for this location yet.</p>
                ) : (
                  locationDates.map(date => (
                    <div key={date.id}>
                      {editingDateId === date.id ? (
                        <form className="admin-cookie-form" onSubmit={handleEditDate} style={{ marginBottom: "12px" }}>
                          {DateFormFields()}
                          <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                            <button type="submit">Save Changes</button>
                            <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                              onClick={() => { setEditingDateId(null); setDateForm(blankDateForm); }}>Cancel</button>
                          </div>
                        </form>
                      ) : (
                        <div className="cart-item admin-cookie-row" style={{ marginBottom: "8px" }}>
                          <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                            <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                              {date.pickup_date}
                              {date.is_active
                                ? <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "#4caf70" }}>Active</span>
                                : <span style={{ marginLeft: "8px", fontSize: "0.72rem", color: "var(--muted)" }}>Hidden</span>}
                            </span>
                            <span style={{ color: "var(--muted)", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                              <Icon name="clock" size={12} />
                              {date.time_slots && date.time_slots.length > 0
                                ? `This date's own hours: ${date.time_slots.map(s => s.label).join(", ")}`
                                : "Uses this location's hours"}
                            </span>
                          </div>
                          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                            <button className="admin-action-btn" onClick={() => handleToggleDateActive(date)}>
                              {date.is_active ? "Hide" : "Show"}
                            </button>
                            <button className="admin-action-btn" onClick={() => startEditingDate(date)}>Edit</button>
                            <button className="admin-action-btn admin-delete-btn" onClick={() => handleDeleteDate(date.id)}>
                              {deleteConfirmDate === date.id ? "Sure?" : "Delete"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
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
