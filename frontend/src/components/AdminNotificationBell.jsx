// AdminNotificationBell — bell icon in the Admin Panel header.
//
// Distinct from NotificationBell.jsx (the customer-facing order-status bell
// shown in the site navbar) — this one reads the shared admin inbox that
// collects new-order alerts, fraud/pending-order alerts, and the automated
// bake list / daily / weekly / monthly reports.

import { useState, useEffect, useRef, useCallback } from "react";
import usePushNotifications from "../hooks/usePushNotifications";
import Icon from "./Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function timeAgo(isoString) {
  if (!isoString) return "";
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diff < 60)    return "just now";
  if (diff < 3600)  return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
  return new Date(isoString).toLocaleDateString();
}

function AdminNotificationBell({ token }) {
  const [open, setOpen]                   = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount]     = useState(0);
  const [loading, setLoading]             = useState(false);
  const wrapRef = useRef(null);

  const { permission, subscribed, loading: pushLoading, subscribe } = usePushNotifications(token);

  const fetchUnreadCount = useCallback(() => {
    fetch(`${API}/admin/notifications/unread-count?token=${token}`)
      .then(r => r.json())
      .then(d => { if (!d.error) setUnreadCount(d.count); })
      .catch(() => {});
  }, [token]);

  const fetchNotifications = useCallback(() => {
    setLoading(true);
    fetch(`${API}/admin/notifications?token=${token}`)
      .then(r => r.json())
      .then(d => { setNotifications(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [token]);

  // Poll the unread count so the badge stays fresh even while the dropdown is closed
  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  // Close the dropdown when clicking outside it
  useEffect(() => {
    function handleClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) fetchNotifications();
  }

  function markAsRead(id) {
    fetch(`${API}/admin/notifications/${id}/read?token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(() => {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
        setUnreadCount(prev => Math.max(0, prev - 1));
      });
  }

  function markAllRead() {
    fetch(`${API}/admin/notifications/read-all?token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(() => {
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);
      });
  }

  // New order notifications always float to the top; everything else stays newest-first
  const sorted = [...notifications].sort((a, b) => {
    if (a.type === "new_order" && b.type !== "new_order") return -1;
    if (b.type === "new_order" && a.type !== "new_order") return 1;
    return b.id - a.id;
  });

  return (
    <div className="admin-notif-wrap" ref={wrapRef}>
      <button className="admin-notif-btn" onClick={toggleOpen} aria-label="Notifications">
        <i className="ti ti-bell" />
        {unreadCount > 0 && (
          <span className="admin-notif-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="admin-notif-dropdown">
          <div className="admin-notif-dropdown-header">
            <span>Notifications</span>
            {unreadCount > 0 && (
              <button className="admin-notif-mark-all-btn" onClick={markAllRead}>Mark all as read</button>
            )}
          </div>

          {"Notification" in window && permission !== "denied" && !subscribed && (
            <button className="admin-notif-enable-push-btn" onClick={subscribe} disabled={pushLoading} style={{ display: "flex", alignItems: "center", gap: "6px", justifyContent: "center" }}>
              {pushLoading ? "Enabling..." : (<><Icon name="bell" size={14} /> Enable browser notifications</>)}
            </button>
          )}

          <div className="admin-notif-list">
            {loading ? (
              <p className="admin-notif-empty">Loading...</p>
            ) : sorted.length === 0 ? (
              <p className="admin-notif-empty">No notifications yet.</p>
            ) : (
              sorted.map(n => (
                <div key={n.id} className={`admin-notif-item ${n.is_read ? "" : "admin-notif-item-unread"}`}>
                  <p className="admin-notif-message">{n.message}</p>
                  <div className="admin-notif-item-footer">
                    <span className="admin-notif-time">{timeAgo(n.created_at)}</span>
                    {!n.is_read && (
                      <button className="admin-notif-mark-read-btn" onClick={() => markAsRead(n.id)}>
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminNotificationBell;
