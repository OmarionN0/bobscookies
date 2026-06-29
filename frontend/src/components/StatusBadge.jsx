// StatusBadge — reusable colored badge showing an order's pipeline status.
// Used in both OrderHistory.jsx (customer view) and Admin.jsx (admin view).
//
// Status values and colors:
//   Pending   → yellow  (order received, not started yet)
//   Baking    → orange  (in the oven)
//   Ready     → green   (ready for pickup or out for delivery)
//   Delivered → grey    (completed)

function StatusBadge({ status }) {
  // Map each status string to its display label and color pair.
  // We handle both old lowercase values ("pending", "complete") from existing
  // orders and the new capitalized values so nothing breaks.
  const CONFIG = {
    // New capitalized values
    Pending:   { label: "Pending",   color: "#f59e0b", bg: "rgba(245,158,11,0.14)"  },
    Baking:    { label: "Baking",    color: "#f97316", bg: "rgba(249,115,22,0.14)"  },
    Ready:     { label: "Ready",     color: "#22c55e", bg: "rgba(34,197,94,0.14)"   },
    Delivered: { label: "Delivered", color: "#9a8070", bg: "rgba(154,128,112,0.14)" },
    // Backward-compatible old values
    pending:   { label: "Pending",   color: "#f59e0b", bg: "rgba(245,158,11,0.14)"  },
    complete:  { label: "Delivered", color: "#9a8070", bg: "rgba(154,128,112,0.14)" },
  };

  const cfg = CONFIG[status] || CONFIG.Pending;

  return (
    <span
      className="status-badge"
      style={{
        color:      cfg.color,
        background: cfg.bg,
        border:     `1px solid ${cfg.color}55`,
      }}
    >
      {cfg.label}
    </span>
  );
}

export default StatusBadge;
