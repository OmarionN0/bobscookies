// NotificationBell — bell icon in the navbar that shows order status updates.
// Polls for new notifications every 30 seconds.
// Clicking opens a dropdown showing the last 5 notifications.
// Unread notifications are highlighted; a badge shows the unread count.

import { useState, useEffect, useRef, useCallback } from "react";
import Icon from "./Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// Formats an ISO timestamp into a human-readable "time ago" string
function timeAgo(isoString) {
  if (!isoString) return "";
  const diff = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diff < 60)    return "just now";
  if (diff < 3600)  return `${Math.floor(diff / 60)} minutes ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
  return `${Math.floor(diff / 86400)} days ago`;
}

function NotificationBell({ token }) {
  const [notifications, setNotifications] = useState([]);
  const [open, setOpen]                   = useState(false);
  const wrapperRef                         = useRef(null);

  const unreadCount = notifications.filter(n => !n.read).length;

  // ── Fetch notifications ────────────────────────────────────────────────────
  const fetchNotifications = useCallback(() => {
    if (!token) return;
    fetch(`${API}/notifications?token=${token}`)
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) setNotifications(data);
      })
      .catch(() => {}); // silent fail — don't disrupt the page
  }, [token]);

  // Fetch on mount and poll every 30 seconds
  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // ── Close dropdown when clicking outside ──────────────────────────────────
  useEffect(() => {
    function handleOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // ── Escape key closes the dropdown ────────────────────────────────────────
  useEffect(() => {
    function handleEsc(e) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, []);

  // ── Mark a single notification as read ────────────────────────────────────
  function markRead(id) {
    fetch(`${API}/notifications/${id}/read?token=${token}`, { method: "PUT" })
      .then(() => {
        setNotifications(prev =>
          prev.map(n => n.id === id ? { ...n, read: true } : n)
        );
      });
  }

  // ── Mark all as read ──────────────────────────────────────────────────────
  function markAllRead() {
    fetch(`${API}/notifications/read-all?token=${token}`, { method: "PUT" })
      .then(() => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      });
  }

  // Show only the 5 most recent in the dropdown
  const displayed = notifications.slice(0, 5);

  return (
    <div className="notif-bell-wrapper" ref={wrapperRef}>
      {/* ── Bell icon button ── */}
      <button
        className="notif-bell-btn"
        onClick={() => setOpen(prev => !prev)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
      >
        <Icon name="bell" size={19} />
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>
        )}
      </button>

      {/* ── Dropdown panel ── */}
      {open && (
        <div className="notif-dropdown">
          <div className="notif-dropdown-header">
            <span className="notif-dropdown-title">Notifications</span>
            {unreadCount > 0 && (
              <button className="notif-mark-all-btn" onClick={markAllRead}>
                Mark all as read
              </button>
            )}
          </div>

          {displayed.length === 0 ? (
            <p className="notif-empty">No notifications yet</p>
          ) : (
            displayed.map(n => (
              <div
                key={n.id}
                className={`notif-item ${n.read ? "" : "notif-item-unread"}`}
                onClick={() => { if (!n.read) markRead(n.id); }}
              >
                {!n.read && <span className="notif-unread-dot" />}
                <div className="notif-item-content">
                  <p className="notif-item-message">{n.message}</p>
                  <span className="notif-item-time">{timeAgo(n.created_at)}</span>
                </div>
              </div>
            ))
          )}

          {notifications.length > 5 && (
            <p className="notif-view-all" style={{ color: "var(--muted)", fontSize: "0.8rem", textAlign: "center", padding: "8px" }}>
              Showing 5 of {notifications.length} notifications
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
