// AdminPickupSettings.jsx — the ONE active pickup date + slot list customers
// see on the order form (GET /pickup-settings). No pickup date set = ordering
// shows as paused there, so make sure this stays current.

import { useState, useEffect } from "react";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const HOUR_OPTIONS   = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTE_OPTIONS = ["00", "15", "30", "45"];

function AdminPickupSettings({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Pickup Settings"; }, []);

  const [pickupSettings, setPickupSettings]   = useState(null);
  const [nextPickupDateInput, setNextPickupDateInput] = useState("");
  const [timeSlotsInput, setTimeSlotsInput]   = useState([]); // [{start:"13:00", end:"14:00"}]
  // Structured "Add Slot" inputs — hour/minute/AM-PM per side, not free text.
  const [newSlot, setNewSlot] = useState({
    startHour: "1", startMinute: "00", startMeridiem: "PM",
    endHour: "2",   endMinute: "00",   endMeridiem: "PM",
  });
  // Inline save feedback rendered right in this panel — a shared message
  // elsewhere on the page was easy to miss after a failed save.
  const [pickupSaveStatus, setPickupSaveStatus]   = useState(null); // "success" | "error" | null
  const [pickupSaveMessage, setPickupSaveMessage] = useState("");
  // Set when the backend returns a warning (active orders tied to the
  // current date) instead of applying the change — shows a confirm step.
  const [pickupChangeWarning, setPickupChangeWarning] = useState(null);

  function fetchPickupSettings() {
    fetch(`${API}/pickup-settings`)
      .then(r => r.json())
      .then(d => {
        setPickupSettings(d);
        setNextPickupDateInput(d.next_pickup_date || "");
        setTimeSlotsInput(d.available_time_slots || []);
      })
      .catch(() => {
        setPickupSaveStatus("error");
        setPickupSaveMessage("Could not load pickup settings. Check your connection and try refreshing.");
      });
  }

  useEffect(() => { fetchPickupSettings(); }, []);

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
      setPickupSaveStatus("error");
      setPickupSaveMessage("Slot end time must be after the start time.");
      return;
    }
    if (timeSlotsInput.some(s => s.start === start)) return; // already added
    // Always kept chronological, same as the backend does on save — no
    // "slots added out of order" state ever exists to warn about.
    setTimeSlotsInput(prev => [...prev, { start, end }].sort((a, b) => a.start.localeCompare(b.start)));
    setPickupSaveStatus(null);
  }

  function handleRemoveSlot(start) {
    setTimeSlotsInput(prev => prev.filter(s => s.start !== start));
  }

  function savePickupSettings(force = false) {
    if (!nextPickupDateInput) {
      setPickupSaveStatus("error");
      setPickupSaveMessage("Set a pickup date first.");
      return;
    }
    if (timeSlotsInput.length === 0) {
      setPickupSaveStatus("error");
      setPickupSaveMessage("Add at least one time slot first.");
      return;
    }
    fetch(`${API}/admin/pickup-settings?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        next_pickup_date:     nextPickupDateInput,
        available_time_slots: timeSlotsInput,
        force,
      }),
    }).then(r => r.json()).then(d => {
      if (d.warning) {
        // Active orders are tied to the current date — confirm before
        // proceeding. Those orders keep their own stored pickup info either
        // way (see main.py), this is purely a heads-up for the admin.
        setPickupChangeWarning(d);
        return;
      }
      if (d.error) {
        setPickupSaveStatus("error");
        setPickupSaveMessage(d.error);
        return;
      }
      setPickupChangeWarning(null);
      setPickupSaveStatus("success");
      setPickupSaveMessage("Saved!");
      showToast("Pickup settings updated!");
      setPickupSettings({ next_pickup_date: d.next_pickup_date, available_time_slots: d.available_time_slots });
      setTimeSlotsInput(d.available_time_slots || []);
    })
      .catch(() => {
        setPickupSaveStatus("error");
        setPickupSaveMessage("Could not connect to the server. Please try again.");
      });
  }

  function handleSavePickupSettings() { savePickupSettings(false); }

  return (
    <div>
      <h1 style={{ color: "var(--gold)" }}>Pickup Settings</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
        The pickup date here applies to every location. These time slots are the <strong>default</strong> —
        any location without its own custom hours (set on the Locations page) uses this list.
      </p>
      {pickupSettings && (
        <p style={{ color: "var(--muted)", fontSize: "0.88rem", margin: "12px 0" }}>
          Currently live: {pickupSettings.next_pickup_date
            ? <><strong style={{ color: "var(--gold)" }}>{pickupSettings.next_pickup_date}</strong>
                {" — "}{(pickupSettings.available_time_slots || []).length} slot(s):
                {" "}{(pickupSettings.available_time_slots || []).map(s => s.label).join(", ") || "none"}</>
            : <span style={{ color: "#e07060" }}>no pickup date set — ordering is paused</span>}
        </p>
      )}
      <div className="daily-limit-panel">
        <div className="daily-limit-controls">
          <div className="field-wrapper" style={{ flexDirection: "row", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
            <label style={{ color: "var(--gold)", whiteSpace: "nowrap" }}>Next pickup date:</label>
            <input type="date" value={nextPickupDateInput}
              onChange={e => setNextPickupDateInput(e.target.value)}
              className="admin-datetime-input" />
          </div>

          <label style={{ color: "var(--gold)", fontSize: "0.85rem", display: "block", marginBottom: "6px" }}>
            Time slots:
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px" }}>
            {timeSlotsInput.length === 0 && (
              <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>No slots added yet.</span>
            )}
            {timeSlotsInput.map(slot => (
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

          {/* ── Structured hour + AM/PM picker for a new slot ── */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "10px" }}>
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

          <button className="admin-action-btn" style={{ marginTop: "4px" }} onClick={handleSavePickupSettings}>
            Save Pickup Settings
          </button>

          {/* ── Inline save feedback — right here, not a shared message elsewhere on the page ── */}
          {pickupSaveStatus && (
            <p style={{
              marginTop: "10px", fontSize: "0.88rem", fontWeight: 600,
              color: pickupSaveStatus === "success" ? "#22c55e" : "#e07060",
              display: "flex", alignItems: "center", gap: "6px",
            }}>
              <Icon name={pickupSaveStatus === "success" ? "circle-check" : "alert-triangle"} size={15} />
              {pickupSaveMessage}
            </p>
          )}

          {/* ── Active-orders warning before applying a date change ── */}
          {pickupChangeWarning && (
            <div style={{
              marginTop: "12px", padding: "12px 16px", borderRadius: "var(--radius)",
              background: "rgba(224,112,96,0.1)", border: "1px solid rgba(224,112,96,0.35)",
            }}>
              <p style={{ color: "#e07060", marginBottom: "10px" }}>{pickupChangeWarning.warning}</p>
              <div style={{ display: "flex", gap: "8px" }}>
                <button className="admin-action-btn admin-delete-btn" onClick={() => savePickupSettings(true)}>
                  Change Anyway
                </button>
                <button className="admin-action-btn" onClick={() => setPickupChangeWarning(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminPickupSettings;
