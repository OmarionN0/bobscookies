// AdminComments.jsx — moderation queue for the homepage "Leave a Little
// Love" comment feature. Mirrors AdminPromoCodes.jsx's list/status/delete
// pattern. Every comment starts "pending" and stays invisible on the public
// homepage until approved here.

import { useState, useEffect } from "react";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminComments({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Comments"; }, []);

  const [adminMsg, setAdminMsg]           = useState("");
  const [comments, setComments]           = useState([]);
  const [filter, setFilter]               = useState("pending"); // pending | approved | rejected | all
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  useEffect(() => { fetchComments(); }, []);

  function fetchComments() {
    fetch(`${API}/admin/comments?token=${token}`)
      .then(r => r.json()).then(d => setComments(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load comments. Check your connection and try refreshing."));
  }

  function setStatus(id, status) {
    fetch(`${API}/admin/comments/${id}/status?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); fetchComments();
    }).catch(() => setAdminMsg("Could not update that comment. Please try again."));
  }

  function handleDelete(id) {
    if (deleteConfirmId !== id) { setDeleteConfirmId(id); return; }
    fetch(`${API}/admin/comments/${id}?token=${token}`, { method: "DELETE" })
      .then(r => r.json()).then(d => {
        if (d.error) { setAdminMsg(d.error); return; }
        showToast(d.message); setDeleteConfirmId(null);
        setComments(c => c.filter(x => x.id !== id));
      })
      .catch(() => { setDeleteConfirmId(null); setAdminMsg("Could not delete that comment. Please try again."); });
  }

  const visible = filter === "all" ? comments : comments.filter(c => c.status === filter);
  const counts  = {
    pending:  comments.filter(c => c.status === "pending").length,
    approved: comments.filter(c => c.status === "approved").length,
    rejected: comments.filter(c => c.status === "rejected").length,
  };

  return (
    <div>
      <h1 style={{ margin: 0 }}>Comments</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "8px" }}>
        Customer comments from the homepage "Leave a Little Love" form. New submissions start pending — approve one to
        show it publicly, or reject it to keep it hidden. Nothing goes live without your approval.
      </p>

      <div style={{ display: "flex", gap: "8px", marginTop: "20px", flexWrap: "wrap" }}>
        {[
          ["pending",  `Pending (${counts.pending})`],
          ["approved", `Approved (${counts.approved})`],
          ["rejected", `Rejected (${counts.rejected})`],
          ["all",      `All (${comments.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            className="admin-action-btn"
            style={filter === key ? { background: "var(--gold)", color: "var(--bg)" } : undefined}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {adminMsg && <p style={{ color: "#e07060", marginTop: "12px" }}>{adminMsg}</p>}

      {visible.length === 0 ? (
        <p style={{ color: "var(--muted)", marginTop: "20px" }}>No comments here.</p>
      ) : (
        visible.map(c => (
          <div key={c.id} className="cart-item admin-cookie-row" style={{ marginTop: "16px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", textAlign: "left", flex: 1, minWidth: 0 }}>
              <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                {c.name}
                {c.rating && <span style={{ color: "var(--gold)", marginLeft: "8px", fontSize: "0.82rem" }}>{c.rating}/5</span>}
                <span style={{
                  marginLeft: "8px", fontSize: "0.72rem",
                  color: c.status === "approved" ? "#4caf70" : c.status === "rejected" ? "#e07060" : "var(--gold)",
                }}>
                  {c.status}
                </span>
              </span>
              <span style={{ color: "var(--muted)", fontSize: "0.9rem" }}>{c.comment}</span>
              <span style={{ color: "var(--muted)", fontSize: "0.75rem" }}>
                {new Date(c.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
              </span>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {c.status !== "approved" && (
                <button className="admin-action-btn" onClick={() => setStatus(c.id, "approved")}>
                  <Icon name="check" size={15} /> Approve
                </button>
              )}
              {c.status !== "rejected" && (
                <button className="admin-action-btn" onClick={() => setStatus(c.id, "rejected")}>
                  <Icon name="x" size={15} /> Reject
                </button>
              )}
              <button className="admin-action-btn admin-delete-btn" onClick={() => handleDelete(c.id)}>
                {deleteConfirmId === c.id ? "Sure? Delete" : "Delete"}
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default AdminComments;
