// StatusBadge — reusable colored badge showing an order's pipeline status.
// Used in both OrderHistory.jsx (customer view) and Admin.jsx (admin view).
//
// Status values and colors:
//   Pending   → yellow  (order received, not started yet)
//   Contacted → blue    (admin has reached out to arrange pickup)
//   Baking    → orange  (in the oven)
//   Ready     → green   (ready for pickup)
//   Completed → grey    (picked up, order finished)

function StatusBadge({ status }) {
  // Map each status string to its display label and color pair.
  // We handle both old lowercase values ("pending", "complete") and the
  // legacy "Delivered" status from existing orders so nothing breaks.
  const CONFIG = {
    // New capitalized values
    Pending:   { label: "Pending",   color: "#f59e0b", bg: "rgba(245,158,11,0.14)"  },
    Contacted: { label: "Contacted", color: "#3b82f6", bg: "rgba(59,130,246,0.14)"  },
    Baking:    { label: "Baking",    color: "#f97316", bg: "rgba(249,115,22,0.14)"  },
    Ready:     { label: "Ready",     color: "#22c55e", bg: "rgba(34,197,94,0.14)"   },
    Completed: { label: "Completed", color: "#9a8070", bg: "rgba(154,128,112,0.14)" },
    // Backward-compatible old values
    pending:   { label: "Pending",   color: "#f59e0b", bg: "rgba(245,158,11,0.14)"  },
    complete:  { label: "Completed", color: "#9a8070", bg: "rgba(154,128,112,0.14)" },
    Delivered: { label: "Completed", color: "#9a8070", bg: "rgba(154,128,112,0.14)" },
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
