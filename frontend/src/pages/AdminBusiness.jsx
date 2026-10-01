// AdminBusiness.jsx — Revenue, Daily Limit, Catering, Audit Log, Users.
// Split out of the old monolithic Admin.jsx (2026-08-20).

import { useState, useEffect } from "react";
import Skeleton from "../components/Skeleton";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminBusiness({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Business"; }, []);

  const [adminMsg, setAdminMsg]           = useState("");

  const [stats, setStats]                 = useState(null);
  const [statsLoading, setStatsLoading]   = useState(true);

  const [dailyLimit, setDailyLimit]       = useState(null);
  const [limitInput, setLimitInput]       = useState("100");

  const [catering, setCatering]           = useState([]);
  const [cateringLoading, setCateringLoading] = useState(true);

  const [auditLogs, setAuditLogs]         = useState([]);
  const [auditTotal, setAuditTotal]       = useState(0);
  const [auditPage, setAuditPage]         = useState(1);
  const [auditLoading, setAuditLoading]   = useState(true);
  const [auditFilter, setAuditFilter]     = useState({
    action: "", admin_username: "", start_date: "", end_date: "",
  });

  const [users, setUsers]                 = useState([]);
  const [searchQuery, setSearchQuery]     = useState("");
  const [foundUser, setFoundUser]         = useState(null);
  const [newPassword, setNewPassword]     = useState("");

  useEffect(() => {
    fetchStats(); fetchDailyLimit(); fetchCatering();
    fetchAuditLogs(); fetchUsers();
  }, []);

  function fetchStats() {
    setStatsLoading(true);
    fetch(`${API}/admin/stats?token=${token}`)
      .then(r => r.json())
      .then(d => { if (!d.error) setStats(d); setStatsLoading(false); })
      .catch(() => setStatsLoading(false));
  }

  function fetchDailyLimit() {
    fetch(`${API}/availability`)
      .then(r => r.json())
      .then(d => { setDailyLimit(d); setLimitInput(String(d.total || 100)); })
      .catch(() => setAdminMsg("Could not load the daily limit. Check your connection and try refreshing."));
  }

  function handleSetLimit() {
    fetch(`${API}/admin/daily-limit?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ total_limit: parseInt(limitInput) || 100 }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast("Daily limit updated!");
      fetchDailyLimit();
    })
      .catch(() => setAdminMsg("Could not update the daily limit. Please try again."));
  }
  function handleToggleOrders(isOpen) {
    fetch(`${API}/admin/daily-limit?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_open: isOpen }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(isOpen ? "Orders reopened!" : "Orders closed early!");
      fetchDailyLimit();
    })
      .catch(() => setAdminMsg("Could not update order availability. Please try again."));
  }

  function fetchCatering() {
    setCateringLoading(true);
    fetch(`${API}/admin/catering?token=${token}`)
      .then(r => r.json())
      .then(d => { setCatering(Array.isArray(d) ? d : []); setCateringLoading(false); })
      .catch(() => setCateringLoading(false));
  }

  function handleCateringStatus(id, status) {
    fetch(`${API}/admin/catering/${id}/status?status=${status}&token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(d => { if (!d.error) { showToast(d.message || "Status updated"); fetchCatering(); } })
      .catch(() => setAdminMsg("Could not update the inquiry status. Please try again."));
  }

  function fetchAuditLogs(page = auditPage, filter = auditFilter) {
    setAuditLoading(true);
    const params = new URLSearchParams({ token, page, page_size: 20 });
    if (filter.action)         params.set("action",         filter.action);
    if (filter.admin_username) params.set("admin_username", filter.admin_username);
    if (filter.start_date)     params.set("start_date",     filter.start_date);
    if (filter.end_date)       params.set("end_date",       filter.end_date);

    fetch(`${API}/admin/audit-logs?${params}`)
      .then(r => r.json())
      .then(d => {
        setAuditLogs(d.logs || []);
        setAuditTotal(d.total || 0);
        setAuditLoading(false);
      })
      .catch(() => setAuditLoading(false));
  }

  function handleAuditFilter(e) {
    e.preventDefault();
    setAuditPage(1);
    fetchAuditLogs(1, auditFilter);
  }

  function exportAuditCSV() {
    const headers = ["ID", "Admin", "Action", "Target", "Old Value", "New Value", "IP Address", "Timestamp"];
    const rows    = auditLogs.map(l => [
      l.id, l.admin_username, l.action, l.target,
      l.old_value || "", l.new_value || "", l.ip_address, l.timestamp,
    ]);
    const csv = [headers, ...rows]
      .map(row => row.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `audit-log-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Human-readable action labels for the audit log table
  const ACTION_LABELS = {
    password_reset:       "Password Reset",
    order_status_update:  "Order Status Update",
    cookie_added:         "Cookie Added",
    cookie_edited:        "Cookie Edited",
    cookie_deleted:       "Cookie Deleted",
    user_blocked:         "User Blocked",
    daily_limit_changed:  "Daily Limit Changed",
    catering_status:      "Catering Status",
    location_added:       "Location Added",
    location_edited:      "Location Edited",
    location_toggled:     "Location Toggled",
    location_deleted:     "Location Deleted",
  };

  // Unique action types for the filter dropdown
  const ACTION_TYPES = Object.keys(ACTION_LABELS);

  function timeAgoAudit(isoString) {
    if (!isoString) return "";
    const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diff < 60)    return "just now";
    if (diff < 3600)  return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
    return new Date(isoString).toLocaleDateString();
  }

  function fetchUsers() {
    fetch(`${API}/admin/users?token=${token}`)
      .then(r => r.json()).then(d => setUsers(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load users. Check your connection and try refreshing."));
  }
  function handleSearch() {
    fetch(`${API}/admin/users/search?query=${searchQuery}&token=${token}`)
      .then(r => r.json()).then(d => setFoundUser(d))
      .catch(() => setAdminMsg("Search failed. Please try again."));
  }
  function handleResetPassword() {
    fetch(`${API}/admin/users/reset-password?username=${foundUser.username}&new_password=${newPassword}&token=${token}`,
      { method: "PUT" }).then(r => r.json()).then(d => setAdminMsg(d.message))
      .catch(() => setAdminMsg("Could not reset the password. Please try again."));
  }
  function handleUnlockUser(username) {
    fetch(`${API}/admin/users/unlock?username=${username}&token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(d => {
        if (d.error) { setAdminMsg(d.error); return; }
        showToast(`${username} has been unlocked`);
        fetchUsers();
      })
      .catch(() => setAdminMsg("Could not unlock the account. Please try again."));
  }

  // Helper: is this user account currently locked?
  function isLocked(user) {
    if (!user.locked_until) return false;
    try {
      const lockedUntil = new Date(user.locked_until);
      return lockedUntil > new Date();
    } catch { return false; }
  }

  return (
    <div>
      <h1 style={{ margin: 0 }}>Business</h1>

      {/* ── Revenue Dashboard ──────────────────────────────────────────────── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginTop: "20px" }}>
        <h2 style={{ color: "var(--gold)", margin: 0 }}>Revenue Dashboard</h2>
        <button className="refresh-btn" onClick={fetchStats}>
          {statsLoading ? "Loading..." : "Refresh Stats"}
        </button>
      </div>
      {statsLoading ? <p style={{ color: "var(--muted)", marginTop: "16px" }}>Loading stats...</p> :
      stats ? (
        <div className="admin-stats-grid" style={{ marginTop: "16px" }}>
          {[
            { label: "Total Revenue",   value: `$${stats.total_revenue.toFixed(2)}`,    sub: "All time" },
            { label: "This Week",       value: `$${stats.week_revenue.toFixed(2)}`,      sub: "Revenue this week" },
            { label: "Today",           value: `$${stats.today_revenue.toFixed(2)}`,     sub: "Revenue today" },
            { label: "Total Orders",    value: stats.total_orders,                       sub: "All time orders" },
            { label: "Most Popular",    value: stats.most_popular,                       sub: "Most ordered bundle" },
            { label: "Average Order",   value: `$${stats.avg_order_value.toFixed(2)}`,   sub: "Average order value" },
            { label: "Total Customers", value: stats.total_customers ?? 0,              sub: "Registered customers" },
            { label: "New This Week",   value: stats.new_customers_this_week ?? 0,      sub: "New customers" },
          ].map((s, i) => (
            <div key={i} className="admin-stat-card">
              <span className="stat-label">{s.label}</span>
              <span className="stat-value" style={{ fontSize: typeof s.value === "string" && s.value.length > 8 ? "1rem" : undefined }}>{s.value}</span>
              <span className="stat-sub">{s.sub}</span>
            </div>
          ))}
        </div>
      ) : <p style={{ color: "var(--muted)", marginTop: "16px" }}>Could not load stats.</p>}


      {/* ── Daily Limit Management ──────────────────────────────────────────── */}
      <h2 style={{ color: "var(--gold)", marginTop: "36px" }}>Daily Cookie Limit</h2>
      {dailyLimit ? (
        <div className="daily-limit-panel">
          <div className="daily-limit-stats">
            <div className="daily-stat">
              <span className="daily-stat-label">Limit today</span>
              <span className="daily-stat-value">{dailyLimit.total}</span>
            </div>
            <div className="daily-stat">
              <span className="daily-stat-label">Ordered</span>
              <span className="daily-stat-value">{dailyLimit.cookies_ordered}</span>
            </div>
            <div className="daily-stat">
              <span className="daily-stat-label">Remaining</span>
              <span className="daily-stat-value" style={{ color: dailyLimit.remaining <= 20 ? "#f97316" : "#22c55e" }}>
                {dailyLimit.remaining}
              </span>
            </div>
            <div className="daily-stat">
              <span className="daily-stat-label">Status</span>
              <span className="daily-stat-value" style={{ fontSize: "0.9rem", color: dailyLimit.is_open ? "#22c55e" : "#e07060" }}>
                {dailyLimit.is_open ? "Open" : "Closed"}
              </span>
            </div>
          </div>
          <div className="daily-limit-controls">
            <div className="field-wrapper" style={{ flexDirection: "row", alignItems: "center", gap: "10px", marginBottom: 0 }}>
              <label style={{ color: "var(--gold)", whiteSpace: "nowrap" }}>Set limit:</label>
              <input type="number" min="1" value={limitInput}
                onChange={e => setLimitInput(e.target.value)} className="custom-qty-input"
                style={{ width: "90px" }} />
              <button className="admin-action-btn" onClick={handleSetLimit}>Update</button>
            </div>
            <div style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
              <button className="admin-action-btn admin-delete-btn"
                onClick={() => handleToggleOrders(false)} disabled={!dailyLimit.is_open}
                style={{ opacity: dailyLimit.is_open ? 1 : 0.4 }}>
                Close Orders Early
              </button>
              <button className="admin-action-btn"
                onClick={() => handleToggleOrders(true)} disabled={dailyLimit.is_open}
                style={{ opacity: !dailyLimit.is_open ? 1 : 0.4 }}>
                Reopen Orders
              </button>
            </div>
          </div>
        </div>
      ) : <p style={{ color: "var(--muted)" }}>Loading daily limit...</p>}


      {/* ── All Users ──────────────────────────────────────────────────────── */}
      <h2 style={{ color: "var(--gold)", marginTop: "36px" }}>All Users</h2>
      {users.length === 0 ? <p>No users yet!</p> : (
        users.map((user, index) => (
          <div key={index} className="cart-item">
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {user.username}
              {/* Locked account badge */}
              {isLocked(user) && (
                <span style={{ background: "rgba(224,112,96,0.15)", color: "#e07060",
                  border: "1px solid rgba(224,112,96,0.4)", fontSize: "0.7rem",
                  fontWeight: 700, padding: "2px 8px", borderRadius: "50px" }}>
                  Locked
                </span>
              )}
            </span>
            <span>{user.email}</span>
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {user.isAdmin
                ? <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}><Icon name="crown" size={13} /> Admin</span>
                : "Customer"}
              {/* Unlock button for locked accounts */}
              {isLocked(user) && (
                <button className="admin-action-btn" style={{ padding: "4px 12px", fontSize: "0.78rem" }}
                  onClick={() => handleUnlockUser(user.username)}>
                  Unlock
                </button>
              )}
            </span>
          </div>
        ))
      )}


      {/* User Search */}
      <h2 style={{ color: "var(--gold)", marginTop: "36px" }}>User Search</h2>
      <div className="field-wrapper">
        <input type="text" placeholder="Search by username, email or phone"
          value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
        <button onClick={handleSearch}>Search</button>
      </div>
      {foundUser && !foundUser.error && (
        <div className="cart-item">
          <div>
            <p>Username: {foundUser.username}</p>
            <p>Email: {foundUser.email}</p>
            <p>Phone: {foundUser.phonenumber}</p>
            <p>Points: {foundUser.points}</p>
            {isLocked(foundUser) && (
              <p style={{ color: "#e07060" }}>Account is currently locked</p>
            )}
          </div>
          <div className="field-wrapper">
            <input type="password" placeholder="New password"
              value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            <button onClick={handleResetPassword}>Reset Password</button>
            {isLocked(foundUser) && (
              <button onClick={() => handleUnlockUser(foundUser.username)}
                style={{ marginTop: "6px" }}>Unlock Account</button>
            )}
          </div>
        </div>
      )}
      {foundUser && foundUser.error && <p style={{ color: "red" }}>{foundUser.error}</p>}
      {adminMsg && <p className="confirmation">{adminMsg}</p>}


      {/* ── Catering Inquiries ─────────────────────────────────────────────── */}
      <h2 style={{ color: "var(--gold)", marginTop: "40px" }}>Catering Inquiries</h2>
      {cateringLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
          {[...Array(3)].map((_, i) => <Skeleton key={i} height="60px" />)}
        </div>
      ) : catering.length === 0 ? (
        <p style={{ color: "var(--muted)" }}>No catering inquiries yet.</p>
      ) : (
        catering.map(inq => (
          <div key={inq.id} className="cart-item admin-order-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: "6px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <span style={{ color: "var(--cream)", fontWeight: 600 }}>{inq.name}</span>
                <span style={{ color: "var(--muted)", fontSize: "0.82rem", marginLeft: "10px" }}>
                  {inq.event_type} · {inq.event_date} · {inq.guests} guests
                </span>
              </div>
              {/* Status badge + dropdown */}
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "3px 10px", borderRadius: "50px",
                  background: inq.status === "Booked" ? "rgba(34,197,94,0.14)"
                    : inq.status === "Contacted" ? "rgba(201,150,58,0.14)" : "rgba(107,114,128,0.14)",
                  color: inq.status === "Booked" ? "#22c55e"
                    : inq.status === "Contacted" ? "var(--gold)" : "var(--muted)",
                  border: `1px solid ${inq.status === "Booked" ? "rgba(34,197,94,0.35)"
                    : inq.status === "Contacted" ? "rgba(201,150,58,0.35)" : "rgba(107,114,128,0.35)"}`,
                }}>
                  {inq.status}
                </span>
                <select className="status-select" value={inq.status}
                  onChange={e => handleCateringStatus(inq.id, e.target.value)}>
                  <option value="New">New</option>
                  <option value="Contacted">Contacted</option>
                  <option value="Booked">Booked</option>
                </select>
                <a href={`mailto:${inq.email}`} className="admin-action-btn" style={{ textDecoration: "none", padding: "6px 12px" }}>
                  Email
                </a>
              </div>
            </div>
            <div style={{ color: "var(--muted)", fontSize: "0.82rem", display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
              <Icon name="mail" size={13} /> {inq.email} · <Icon name="phone" size={13} /> {inq.phone}
              {inq.cookies_needed > 0 && ` · ${inq.cookies_needed} cookies needed`}
              {inq.flavors && ` · Flavors: ${inq.flavors}`}
            </div>
            {inq.special_requests && (
              <div style={{ color: "var(--muted)", fontSize: "0.8rem", fontStyle: "italic" }}>
                "{inq.special_requests}"
              </div>
            )}
          </div>
        ))
      )}

      {/* ── Audit Log ──────────────────────────────────────────────────────
          Read-only record of every significant admin action.
          Cannot be deleted — this is intentional for security accountability.
      ──────────────────────────────────────────────────────────────────── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "40px", flexWrap: "wrap", gap: "10px" }}>
        <h2 style={{ color: "var(--gold)", margin: 0 }}>Audit Log</h2>
        <button className="admin-action-btn" onClick={exportAuditCSV}>
          Export CSV
        </button>
      </div>

      {/* ── Filter bar ── */}
      <form className="audit-filter-bar" onSubmit={handleAuditFilter}>
        <select className="status-select" value={auditFilter.action}
          onChange={e => setAuditFilter(p => ({ ...p, action: e.target.value }))}>
          <option value="">All actions</option>
          {ACTION_TYPES.map(a => (
            <option key={a} value={a}>{ACTION_LABELS[a] || a}</option>
          ))}
        </select>
        <input type="text" placeholder="Admin username" className="audit-filter-input"
          value={auditFilter.admin_username}
          onChange={e => setAuditFilter(p => ({ ...p, admin_username: e.target.value }))} />
        <input type="date" className="audit-filter-input" value={auditFilter.start_date}
          onChange={e => setAuditFilter(p => ({ ...p, start_date: e.target.value }))} />
        <input type="date" className="audit-filter-input" value={auditFilter.end_date}
          onChange={e => setAuditFilter(p => ({ ...p, end_date: e.target.value }))} />
        <button type="submit" className="admin-action-btn">Filter</button>
        <button type="button" className="admin-action-btn"
          onClick={() => { const f = { action: "", admin_username: "", start_date: "", end_date: "" }; setAuditFilter(f); setAuditPage(1); fetchAuditLogs(1, f); }}>
          Clear
        </button>
      </form>

      {/* ── Audit table ── */}
      {auditLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "12px" }}>
          {[...Array(5)].map((_, i) => <Skeleton key={i} height="44px" />)}
        </div>
      ) : auditLogs.length === 0 ? (
        <p style={{ color: "var(--muted)", marginTop: "12px" }}>No audit log entries found.</p>
      ) : (
        <div className="audit-table-wrapper">
          <table className="audit-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Target</th>
                <th>Old Value</th>
                <th>New Value</th>
                <th>IP Address</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map(log => (
                <tr key={log.id}>
                  <td title={log.timestamp} style={{ whiteSpace: "nowrap" }}>
                    {timeAgoAudit(log.timestamp)}
                  </td>
                  <td style={{ color: "var(--gold)", fontWeight: 600 }}>{log.admin_username}</td>
                  <td>
                    <span className="audit-action-badge">
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                  </td>
                  <td>{log.target}</td>
                  <td style={{ color: "var(--muted)", fontSize: "0.82rem" }}>{log.old_value || ""}</td>
                  <td style={{ color: "#4caf70", fontSize: "0.82rem" }}>{log.new_value || ""}</td>
                  <td style={{ color: "var(--muted)", fontSize: "0.78rem", fontFamily: "monospace" }}>
                    {log.ip_address}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Pagination ── */}
      {auditTotal > 20 && (
        <div className="audit-pagination">
          <button className="admin-action-btn" disabled={auditPage <= 1}
            onClick={() => { const p = auditPage - 1; setAuditPage(p); fetchAuditLogs(p); }}>
            Previous
          </button>
          <span style={{ color: "var(--muted)", fontSize: "0.88rem" }}>
            Page {auditPage} of {Math.ceil(auditTotal / 20)}
            {" "}({auditTotal} entries)
          </span>
          <button className="admin-action-btn" disabled={auditPage >= Math.ceil(auditTotal / 20)}
            onClick={() => { const p = auditPage + 1; setAuditPage(p); fetchAuditLogs(p); }}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export default AdminBusiness;
