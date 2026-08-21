// AdminRewards.jsx — support/cost-tracking view of every reward code issued
// via /rewards/redeem. "Estimated cost" uses each tier's dollar cap since
// percent-off discounts vary by order — see tier_cost() in main.py.

import { useState, useEffect } from "react";
import Skeleton from "../components/Skeleton";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminRewards({ token }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Rewards"; }, []);

  const [redemptions, setRedemptions]           = useState([]);
  const [redemptionsSummary, setRedemptionsSummary] = useState(null);
  const [redemptionsTotal, setRedemptionsTotal] = useState(0);
  const [redemptionsPage, setRedemptionsPage]   = useState(1);
  const [redemptionsLoading, setRedemptionsLoading] = useState(true);
  const [redemptionsFilter, setRedemptionsFilter] = useState({
    username: "", code: "", status: "",
  });

  useEffect(() => { fetchRedemptions(); }, []);

  function fetchRedemptions(page = redemptionsPage, filter = redemptionsFilter) {
    setRedemptionsLoading(true);
    const params = new URLSearchParams({ token, page, page_size: 20 });
    if (filter.username) params.set("username", filter.username);
    if (filter.code)     params.set("code",     filter.code);
    if (filter.status)   params.set("status",   filter.status);

    fetch(`${API}/admin/rewards/redemptions?${params}`)
      .then(r => r.json())
      .then(d => {
        setRedemptions(d.redemptions || []);
        setRedemptionsTotal(d.total || 0);
        setRedemptionsSummary(d.summary || null);
        setRedemptionsLoading(false);
      })
      .catch(() => setRedemptionsLoading(false));
  }

  function handleRedemptionFilter(e) {
    e.preventDefault();
    setRedemptionsPage(1);
    fetchRedemptions(1, redemptionsFilter);
  }

  return (
    <div>
      <h1 style={{ color: "var(--gold)" }}>Reward Redemptions</h1>

      {redemptionsSummary && (
        <div className="admin-stats-grid" style={{ marginTop: "16px" }}>
          {[
            { label: "Total Issued",   value: redemptionsSummary.total_issued,        sub: "Codes ever claimed" },
            { label: "Used",           value: redemptionsSummary.total_used,           sub: "Applied to a paid order" },
            { label: "Active Unused",  value: redemptionsSummary.total_unused_active,  sub: "Not used, not expired" },
            { label: "Expired Unused", value: redemptionsSummary.total_expired_unused, sub: "Never used, now expired" },
            { label: "Est. Cost Redeemed", value: `$${redemptionsSummary.estimated_cost_redeemed.toFixed(2)}`, sub: "Worst-case discount value" },
          ].map((s, i) => (
            <div key={i} className="admin-stat-card">
              <span className="stat-label">{s.label}</span>
              <span className="stat-value">{s.value}</span>
              <span className="stat-sub">{s.sub}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Filter bar ── */}
      <form className="audit-filter-bar" onSubmit={handleRedemptionFilter}>
        <input type="text" placeholder="Username" className="audit-filter-input"
          value={redemptionsFilter.username}
          onChange={e => setRedemptionsFilter(p => ({ ...p, username: e.target.value }))} />
        <input type="text" placeholder="Code (e.g. BC-A1B2C3D4)" className="audit-filter-input"
          value={redemptionsFilter.code}
          onChange={e => setRedemptionsFilter(p => ({ ...p, code: e.target.value }))} />
        <select className="status-select" value={redemptionsFilter.status}
          onChange={e => setRedemptionsFilter(p => ({ ...p, status: e.target.value }))}>
          <option value="">All statuses</option>
          <option value="used">Used</option>
          <option value="unused">Active (unused)</option>
          <option value="expired">Expired</option>
        </select>
        <button type="submit" className="admin-action-btn">Filter</button>
        <button type="button" className="admin-action-btn"
          onClick={() => { const f = { username: "", code: "", status: "" }; setRedemptionsFilter(f); setRedemptionsPage(1); fetchRedemptions(1, f); }}>
          Clear
        </button>
      </form>

      {/* ── Redemptions table ── */}
      {redemptionsLoading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "12px" }}>
          {[...Array(5)].map((_, i) => <Skeleton key={i} height="44px" />)}
        </div>
      ) : redemptions.length === 0 ? (
        <p style={{ color: "var(--muted)", marginTop: "12px" }}>No reward redemptions found.</p>
      ) : (
        <div className="audit-table-wrapper">
          <table className="audit-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Username</th>
                <th>Reward</th>
                <th>Status</th>
                <th>Claimed</th>
                <th>Used / Expires</th>
                <th>Order</th>
              </tr>
            </thead>
            <tbody>
              {redemptions.map(r => (
                <tr key={r.id}>
                  <td style={{ fontFamily: "monospace" }}>{r.code}</td>
                  <td style={{ color: "var(--gold)", fontWeight: 600 }}>{r.username}</td>
                  <td>{r.label}</td>
                  <td>
                    <span style={{
                      fontSize: "0.72rem", fontWeight: 700, padding: "2px 10px", borderRadius: "50px",
                      color: r.used ? "#22c55e" : r.expired ? "var(--muted)" : "var(--gold)",
                      background: r.used ? "rgba(34,197,94,0.14)" : r.expired ? "rgba(107,114,128,0.14)" : "rgba(201,150,58,0.14)",
                    }}>
                      {r.used ? "Used" : r.expired ? "Expired" : "Active"}
                    </span>
                  </td>
                  <td title={r.created_at} style={{ whiteSpace: "nowrap" }}>
                    {r.created_at ? new Date(r.created_at).toLocaleDateString() : ""}
                  </td>
                  <td style={{ color: "var(--muted)", fontSize: "0.82rem", whiteSpace: "nowrap" }}>
                    {r.used
                      ? (r.used_at ? new Date(r.used_at).toLocaleDateString() : "")
                      : (r.expires_at ? new Date(r.expires_at).toLocaleDateString() : "")}
                  </td>
                  <td style={{ color: "var(--muted)", fontSize: "0.82rem" }}>{r.order_id ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Pagination ── */}
      {redemptionsTotal > 20 && (
        <div className="audit-pagination">
          <button className="admin-action-btn" disabled={redemptionsPage <= 1}
            onClick={() => { const p = redemptionsPage - 1; setRedemptionsPage(p); fetchRedemptions(p); }}>
            Previous
          </button>
          <span style={{ color: "var(--muted)", fontSize: "0.88rem" }}>
            Page {redemptionsPage} of {Math.ceil(redemptionsTotal / 20)}
            {" "}({redemptionsTotal} entries)
          </span>
          <button className="admin-action-btn" disabled={redemptionsPage >= Math.ceil(redemptionsTotal / 20)}
            onClick={() => { const p = redemptionsPage + 1; setRedemptionsPage(p); fetchRedemptions(p); }}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export default AdminRewards;
