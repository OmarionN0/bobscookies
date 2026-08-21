import { useState, useEffect } from "react";
import StatusBadge from "../components/StatusBadge";
import Skeleton from "../components/Skeleton";
import AdminNotificationBell from "../components/AdminNotificationBell";
import CookieImage from "../components/CookieImage";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Admin({ token, showToast }) {

  useEffect(() => { document.title = "Bob's Cookies | Admin Panel"; }, []);

  // ── State ──────────────────────────────────────────────────────────────────
  const [orders, setOrders]               = useState([]);
  const [users, setUsers]                 = useState([]);
  const [searchQuery, setSearchQuery]     = useState("");
  const [foundUser, setFoundUser]         = useState(null);
  const [newPassword, setNewPassword]     = useState("");
  const [adminMsg, setAdminMsg]           = useState("");

  const [menuCookies, setMenuCookies]     = useState([]);
  const [editingCookie, setEditingCookie] = useState(null);
  const [deleteConfirmCookie, setDeleteConfirmCookie] = useState(null);
  const blankCookieForm = { name: "", description: "", price: "", allergens: "", image: "", instock: true };
  const [cookieForm, setCookieForm]       = useState(blankCookieForm);
  const [showAddCookieForm, setShowAddCookieForm] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadingCookieId, setUploadingCookieId] = useState(null);

  // ── Fan Favorites (homepage carousel) ──────────────────────────────────────
  const [fanFavorites, setFanFavorites]     = useState([]);
  const [editingFavorite, setEditingFavorite] = useState(null);
  const [deleteConfirmFavorite, setDeleteConfirmFavorite] = useState(null);
  const blankFavoriteForm = { name: "", description: "", image: "", sort_order: "0" };
  const [favoriteForm, setFavoriteForm]     = useState(blankFavoriteForm);
  const [showAddFavoriteForm, setShowAddFavoriteForm] = useState(false);
  const [favoriteImageUploading, setFavoriteImageUploading] = useState(false);
  const [uploadingFavoriteId, setUploadingFavoriteId] = useState(null);

  const [bundles, setBundles]             = useState([]);
  const [editingBundle, setEditingBundle] = useState(null);
  const [deleteConfirmBundle, setDeleteConfirmBundle] = useState(null);
  const blankBundleForm = { name: "", quantity: "", price: "", savings: "0",
    description: "", isActive: true, isSpecial: false, category: "everyday", badge: "" };
  const [bundleForm, setBundleForm]       = useState(blankBundleForm);
  const [showAddBundleForm, setShowAddBundleForm] = useState(false);

  const [stats, setStats]                 = useState(null);
  const [statsLoading, setStatsLoading]   = useState(true);

  // ── Daily limit state ──────────────────────────────────────────────────────
  const [dailyLimit, setDailyLimit]       = useState(null);
  const [limitInput, setLimitInput]       = useState("100");

  // ── Pickup settings (admin-set next pickup date + time slots) ──────────────
  const [pickupSettings, setPickupSettings]   = useState(null);
  const [nextPickupDateInput, setNextPickupDateInput] = useState("");
  const [timeSlotsInput, setTimeSlotsInput]   = useState([]);
  const [newSlotInput, setNewSlotInput]       = useState("");

  // ── Cookie of the Week ──────────────────────────────────────────────────────
  const [featureTaglines, setFeatureTaglines] = useState({});  // { [cookieId]: tagline string }

  // ── Catering inquiries ──────────────────────────────────────────────────────
  const [catering, setCatering]           = useState([]);
  const [cateringLoading, setCateringLoading] = useState(true);

  // ── Audit log ──────────────────────────────────────────────────────────────
  const [auditLogs, setAuditLogs]         = useState([]);
  const [auditTotal, setAuditTotal]       = useState(0);
  const [auditPage, setAuditPage]         = useState(1);
  const [auditLoading, setAuditLoading]   = useState(true);
  const [auditFilter, setAuditFilter]     = useState({
    action: "", admin_username: "", start_date: "", end_date: "",
  });

  // ── Pickup lifecycle (pay-at-pickup + pickup date/time confirmation) ───────
  // orderId currently showing the "set official pickup time" picker, and the
  // datetime-local input value for it.
  const [confirmingPickup, setConfirmingPickup]     = useState(null);
  const [officialPickupInput, setOfficialPickupInput] = useState("");

  // ── Reward redemptions ────────────────────────────────────────────────────
  const [redemptions, setRedemptions]           = useState([]);
  const [redemptionsSummary, setRedemptionsSummary] = useState(null);
  const [redemptionsTotal, setRedemptionsTotal] = useState(0);
  const [redemptionsPage, setRedemptionsPage]   = useState(1);
  const [redemptionsLoading, setRedemptionsLoading] = useState(true);
  const [redemptionsFilter, setRedemptionsFilter] = useState({
    username: "", code: "", status: "",
  });

  // ── Load on mount ──────────────────────────────────────────────────────────
  useEffect(() => {
    fetchOrders(); fetchUsers(); fetchMenuCookies(); fetchFanFavorites();
    fetchBundles(); fetchStats(); fetchDailyLimit(); fetchPickupSettings(); fetchCatering();
    fetchAuditLogs(); fetchRedemptions();
  }, []);

  function fetchOrders() {
    fetch(`${API}/admin/orders?token=${token}`)
      .then(r => r.json()).then(d => setOrders(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load orders. Check your connection and try refreshing."));
  }
  function fetchUsers() {
    fetch(`${API}/admin/users?token=${token}`)
      .then(r => r.json()).then(d => setUsers(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load users. Check your connection and try refreshing."));
  }
  function fetchMenuCookies() {
    fetch(`${API}/cookies`)
      .then(r => r.json()).then(d => setMenuCookies(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load cookies. Check your connection and try refreshing."));
  }
  function fetchFanFavorites() {
    fetch(`${API}/fan-favorites`)
      .then(r => r.json()).then(d => {
        const data = Array.isArray(d) ? d : [];
        setFanFavorites(data);
        console.log("fanFavorites state set to:", data);
      })
      .catch(() => setAdminMsg("Could not load fan favorites. Check your connection and try refreshing."));
  }
  function fetchBundles() {
    fetch(`${API}/admin/bundles?token=${token}`)
      .then(r => r.json()).then(d => setBundles(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load bundles. Check your connection and try refreshing."));
  }
  function fetchStats() {
    setStatsLoading(true);
    fetch(`${API}/admin/stats?token=${token}`)
      .then(r => r.json())
      .then(d => { if (!d.error) setStats(d); setStatsLoading(false); })
      .catch(() => setStatsLoading(false));
  }
  function fetchCatering() {
    setCateringLoading(true);
    fetch(`${API}/admin/catering?token=${token}`)
      .then(r => r.json())
      .then(d => { setCatering(Array.isArray(d) ? d : []); setCateringLoading(false); })
      .catch(() => setCateringLoading(false));
  }

  // ── Audit log functions ────────────────────────────────────────────────────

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

  function handleFeatureCookie(cookieId) {
    const tagline = featureTaglines[cookieId] || "";
    fetch(`${API}/admin/cookies/${cookieId}/feature?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tagline }),
    })
      .then(r => r.json())
      .then(d => { if (!d.error) { showToast(d.message); fetchMenuCookies(); } else { setAdminMsg(d.error); } })
      .catch(() => setAdminMsg("Could not update the featured cookie. Please try again."));
  }

  function handleUnfeatureAll() {
    fetch(`${API}/admin/cookies/0/unfeature?token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(() => fetchMenuCookies())
      .catch(() => setAdminMsg("Could not clear the featured cookie. Please try again."));
  }

  function handleCateringStatus(id, status) {
    fetch(`${API}/admin/catering/${id}/status?status=${status}&token=${token}`, { method: "PUT" })
      .then(r => r.json())
      .then(d => { if (!d.error) { showToast(d.message || "Status updated"); fetchCatering(); } })
      .catch(() => setAdminMsg("Could not update the inquiry status. Please try again."));
  }

  function fetchDailyLimit() {
    fetch(`${API}/availability`)
      .then(r => r.json())
      .then(d => { setDailyLimit(d); setLimitInput(String(d.total || 100)); })
      .catch(() => setAdminMsg("Could not load the daily limit. Check your connection and try refreshing."));
  }

  // ── Pickup settings ─────────────────────────────────────────────────────────
  function fetchPickupSettings() {
    fetch(`${API}/pickup-settings`)
      .then(r => r.json())
      .then(d => {
        setPickupSettings(d);
        setNextPickupDateInput(d.next_pickup_date || "");
        setTimeSlotsInput(d.available_time_slots || []);
      })
      .catch(() => setAdminMsg("Could not load pickup settings. Check your connection and try refreshing."));
  }

  function handleAddSlot() {
    const slot = newSlotInput.trim();
    if (!slot || timeSlotsInput.includes(slot)) return;
    setTimeSlotsInput(prev => [...prev, slot]);
    setNewSlotInput("");
  }

  function handleRemoveSlot(slot) {
    setTimeSlotsInput(prev => prev.filter(s => s !== slot));
  }

  function handleSavePickupSettings() {
    if (!nextPickupDateInput) { setAdminMsg("Set a pickup date first."); return; }
    fetch(`${API}/admin/pickup-settings?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        next_pickup_date:     nextPickupDateInput,
        available_time_slots: timeSlotsInput,
      }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast("Pickup settings updated!");
      setPickupSettings({ next_pickup_date: d.next_pickup_date, available_time_slots: d.available_time_slots });
    })
      .catch(() => setAdminMsg("Could not update pickup settings. Please try again."));
  }

  // ── User management ────────────────────────────────────────────────────────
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

  // ── Order management ───────────────────────────────────────────────────────
  function handleUpdateStatus(orderId, newStatus) {
    fetch(`${API}/admin/orders/${orderId}/status?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast("Order status updated!");
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    })
      .catch(() => setAdminMsg("Could not update the order status. Please try again."));
  }

  // ── Pickup lifecycle: pending -> confirmed -> picked_up ────────────────────
  // Separate from handleUpdateStatus above, which manages the bakery workflow
  // field. "confirmed" requires an official pickup datetime and triggers the
  // customer confirmation email; "picked_up" awards points / spends any
  // reward code / folds total_due into total_amount (all handled backend-side).
  function handlePickupStatusUpdate(orderId, newStatus, officialPickupDatetime = null) {
    const body = { status: newStatus };
    if (officialPickupDatetime) {
      // datetime-local inputs omit seconds — pad so the backend's
      // datetime.fromisoformat() has a fully-formed string to parse.
      body.official_pickup_datetime = officialPickupDatetime.length === 16
        ? `${officialPickupDatetime}:00` : officialPickupDatetime;
    }
    fetch(`${API}/admin/orders/${orderId}/status?token=${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(
        newStatus === "confirmed" ? "Pickup confirmed — customer notified by email!" :
        newStatus === "picked_up" ? "Order marked as picked up!" :
        "Pickup status updated!"
      );
      setConfirmingPickup(null);
      setOfficialPickupInput("");
      fetchOrders();
    })
      .catch(() => setAdminMsg("Could not update pickup status. Please try again."));
  }

  // ── Daily limit management ─────────────────────────────────────────────────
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

  // ── Cookie flavor management ───────────────────────────────────────────────
  function handleCookieField(f, v) { setCookieForm(p => ({ ...p, [f]: v })); }

  function handleCookieImageUpload(file) {
    if (!file) return;
    setImageUploading(true);
    const body = new FormData();
    body.append("file", file);
    fetch(`${API}/admin/upload-image?token=${token}`, { method: "POST", body })
      .then(r => r.json())
      .then(d => {
        setImageUploading(false);
        if (d.error) { setAdminMsg(d.error); return; }
        handleCookieField("image", d.url);
      })
      .catch(() => { setImageUploading(false); setAdminMsg("Upload failed. Please try again."); });
  }

  // Per-row upload from the cookie list — uploads the file, then immediately
  // saves the returned URL onto that cookie, no need to open the edit form.
  function handleRowImageUpload(cookieId, file) {
    if (!file) return;
    setUploadingCookieId(cookieId);
    const body = new FormData();
    body.append("file", file);
    fetch(`${API}/admin/upload-image?token=${token}`, { method: "POST", body })
      .then(r => r.json())
      .then(d => {
        if (d.error) { setAdminMsg(d.error); setUploadingCookieId(null); return null; }
        return fetch(`${API}/admin/cookies/${cookieId}/image?token=${token}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_url: d.url }),
        }).then(r => r.json());
      })
      .then(d => {
        setUploadingCookieId(null);
        if (!d) return;
        if (d.error) { setAdminMsg(d.error); return; }
        setMenuCookies(prev => prev.map(c => c.id === cookieId ? { ...c, image: d.image } : c));
        showToast(`${d.name}'s photo updated!`);
      })
      .catch(() => { setUploadingCookieId(null); setAdminMsg("Upload failed. Please try again."); });
  }

  function handleAddCookie(e) {
    e.preventDefault();
    fetch(`${API}/admin/cookies?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cookieForm, price: parseFloat(cookieForm.price) || 0 }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setCookieForm(blankCookieForm); setShowAddCookieForm(false); fetchMenuCookies();
    })
      .catch(() => setAdminMsg("Could not add the cookie. Please try again."));
  }
  function startEditingCookie(cookie) {
    setEditingCookie(cookie.id);
    setCookieForm({ name: cookie.name, description: cookie.description,
      price: String(cookie.price), allergens: cookie.allergens || "",
      image: cookie.image || "", instock: cookie.instock });
    setShowAddCookieForm(false);
  }
  function handleEditCookie(e) {
    e.preventDefault();
    fetch(`${API}/admin/cookies/${editingCookie}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cookieForm, price: parseFloat(cookieForm.price) || 0 }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingCookie(null); setCookieForm(blankCookieForm); fetchMenuCookies();
    })
      .catch(() => setAdminMsg("Could not save changes. Please try again."));
  }
  function handleDeleteCookie(id, name) {
    if (deleteConfirmCookie === id) {
      fetch(`${API}/admin/cookies/${id}?token=${token}`, { method: "DELETE" })
        .then(r => r.json()).then(d => {
          if (d.error) { setAdminMsg(d.error); return; }
          showToast("Cookie deleted successfully"); setDeleteConfirmCookie(null);
          setMenuCookies(p => p.filter(c => c.id !== id));
        })
        .catch(() => { setDeleteConfirmCookie(null); setAdminMsg("Could not delete the cookie. Please try again."); });
    } else { setDeleteConfirmCookie(id); }
  }

  // ── Fan Favorites management ───────────────────────────────────────────────
  function handleFavoriteField(f, v) { setFavoriteForm(p => ({ ...p, [f]: v })); }

  function handleFavoriteImageUpload(file) {
    if (!file) return;
    setFavoriteImageUploading(true);
    const body = new FormData();
    body.append("file", file);
    fetch(`${API}/admin/upload-image?token=${token}`, { method: "POST", body })
      .then(r => r.json())
      .then(d => {
        setFavoriteImageUploading(false);
        if (d.error) { setAdminMsg(d.error); return; }
        handleFavoriteField("image", d.url);
      })
      .catch(() => { setFavoriteImageUploading(false); setAdminMsg("Upload failed. Please try again."); });
  }

  // Per-row upload from the fan favorites list — same pattern as cookie photos:
  // upload, then immediately save the URL onto that favorite.
  function handleRowFavoriteImageUpload(favoriteId, file) {
    if (!file) return;
    setUploadingFavoriteId(favoriteId);
    const body = new FormData();
    body.append("file", file);
    fetch(`${API}/admin/upload-image?token=${token}`, { method: "POST", body })
      .then(r => r.json())
      .then(d => {
        if (d.error) { setAdminMsg(d.error); setUploadingFavoriteId(null); return null; }
        return fetch(`${API}/admin/fan-favorites/${favoriteId}/image?token=${token}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_url: d.url }),
        }).then(r => r.json());
      })
      .then(d => {
        setUploadingFavoriteId(null);
        if (!d) return;
        if (d.error) { setAdminMsg(d.error); return; }
        setFanFavorites(prev => prev.map(f => f.id === favoriteId ? { ...f, image: d.image } : f));
        showToast(`${d.name}'s photo updated!`);
      })
      .catch(() => { setUploadingFavoriteId(null); setAdminMsg("Upload failed. Please try again."); });
  }

  function handleAddFavorite(e) {
    e.preventDefault();
    fetch(`${API}/admin/fan-favorites?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...favoriteForm, sort_order: parseInt(favoriteForm.sort_order) || 0 }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setFavoriteForm(blankFavoriteForm); setShowAddFavoriteForm(false); fetchFanFavorites();
    })
      .catch(() => setAdminMsg("Could not add the favorite. Please try again."));
  }
  function startEditingFavorite(favorite) {
    setEditingFavorite(favorite.id);
    setFavoriteForm({ name: favorite.name, description: favorite.description,
      image: favorite.image || "", sort_order: String(favorite.sort_order) });
    setShowAddFavoriteForm(false);
  }
  function handleEditFavorite(e) {
    e.preventDefault();
    fetch(`${API}/admin/fan-favorites/${editingFavorite}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...favoriteForm, sort_order: parseInt(favoriteForm.sort_order) || 0 }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingFavorite(null); setFavoriteForm(blankFavoriteForm); fetchFanFavorites();
    })
      .catch(() => setAdminMsg("Could not save changes. Please try again."));
  }
  function handleDeleteFavorite(id) {
    console.log("handleDeleteFavorite called with id:", id);
    // First click just arms the confirmation — the actual DELETE only fires
    // once deleteConfirmFavorite already equals this id, i.e. on a second,
    // deliberate click. cancelDeleteFavorite (wired to the Cancel button)
    // is the only other thing that touches this state, so it can't reset
    // between clicks unless the admin explicitly backs out.
    if (deleteConfirmFavorite !== id) {
      setDeleteConfirmFavorite(id);
      return;
    }

    fetch(`${API}/admin/fan-favorites/${id}?token=${token}`, { method: "DELETE" })
      .then(r => r.json())
      .then(d => {
        console.log("DELETE /admin/fan-favorites response:", d);
        if (d.error) { setAdminMsg(d.error); return; }
        showToast("Fan favorite deleted");
        setDeleteConfirmFavorite(null);
        setFanFavorites(prev => prev.filter(f => f.id !== id));
      })
      .catch(err => {
        console.error("DELETE /admin/fan-favorites failed:", err);
        setDeleteConfirmFavorite(null);
        setAdminMsg("Could not delete the favorite. Please try again.");
      });
  }

  function cancelDeleteFavorite() {
    setDeleteConfirmFavorite(null);
  }

  // ── Bundle management ──────────────────────────────────────────────────────
  function handleBundleField(f, v) { setBundleForm(p => ({ ...p, [f]: v })); }
  function handleAddBundle(e) {
    e.preventDefault();
    fetch(`${API}/admin/bundles?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...bundleForm, quantity: parseInt(bundleForm.quantity) || 0,
        price: parseFloat(bundleForm.price) || 0, savings: parseFloat(bundleForm.savings) || 0,
        badge: bundleForm.badge || null }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setBundleForm(blankBundleForm); setShowAddBundleForm(false); fetchBundles();
    })
      .catch(() => setAdminMsg("Could not add the bundle. Please try again."));
  }
  function startEditingBundle(bundle) {
    setEditingBundle(bundle.id);
    setBundleForm({ name: bundle.name, quantity: String(bundle.quantity),
      price: String(bundle.price), savings: String(bundle.savings),
      description: bundle.description, isActive: bundle.isActive,
      isSpecial: bundle.isSpecial, category: bundle.category, badge: bundle.badge || "" });
    setShowAddBundleForm(false);
  }
  function handleEditBundle(e) {
    e.preventDefault();
    fetch(`${API}/admin/bundles/${editingBundle}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...bundleForm, quantity: parseInt(bundleForm.quantity) || 0,
        price: parseFloat(bundleForm.price) || 0, savings: parseFloat(bundleForm.savings) || 0,
        badge: bundleForm.badge || null }),
    }).then(r => r.json()).then(d => {
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingBundle(null); setBundleForm(blankBundleForm); fetchBundles();
    })
      .catch(() => setAdminMsg("Could not save changes. Please try again."));
  }
  function handleDeleteBundle(id) {
    if (deleteConfirmBundle === id) {
      fetch(`${API}/admin/bundles/${id}?token=${token}`, { method: "DELETE" })
        .then(r => r.json()).then(d => {
          if (d.error) { setAdminMsg(d.error); return; }
          showToast("Bundle deleted"); setDeleteConfirmBundle(null);
          setBundles(p => p.filter(b => b.id !== id));
        })
        .catch(() => { setDeleteConfirmBundle(null); setAdminMsg("Could not delete the bundle. Please try again."); });
    } else { setDeleteConfirmBundle(id); }
  }
  function handleToggleBundleActive(bundle) {
    fetch(`${API}/admin/bundles/${bundle.id}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...bundle, isActive: !bundle.isActive, badge: bundle.badge }),
    }).then(r => r.json()).then(d => { if (!d.error) { showToast(d.message); fetchBundles(); } })
      .catch(() => setAdminMsg("Could not update the bundle. Please try again."));
  }

  // ── Shared form field renderers ────────────────────────────────────────────
  function CookieFormFields() {
    return (
      <div className="form-grid">
        <div className="field-wrapper"><label>Cookie Name</label>
          <input type="text" placeholder="e.g. Brown Butter Toffee" value={cookieForm.name}
            onChange={e => handleCookieField("name", e.target.value)} required /></div>
        <div className="field-wrapper"><label>Price ($)</label>
          <input type="number" step="0.01" placeholder="e.g. 3.50" value={cookieForm.price}
            onChange={e => handleCookieField("price", e.target.value)} required /></div>
        <div className="field-wrapper full-width"><label>Description</label>
          <textarea placeholder="Describe the cookie..." value={cookieForm.description}
            onChange={e => handleCookieField("description", e.target.value)} /></div>
        <div className="field-wrapper"><label>Allergens</label>
          <input type="text" placeholder="e.g. Gluten, Dairy, Nuts" value={cookieForm.allergens}
            onChange={e => handleCookieField("allergens", e.target.value)} /></div>
        <div className="field-wrapper full-width">
          <label>Cookie Photo</label>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            {cookieForm.image && (
              <img src={cookieForm.image} alt="Preview"
                style={{ width: "56px", height: "56px", objectFit: "cover", borderRadius: "8px",
                  border: "1px solid rgba(201,150,58,0.3)" }} />
            )}
            <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0 }}>
              {imageUploading ? "Uploading..." : "Upload Photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                disabled={imageUploading}
                onChange={e => handleCookieImageUpload(e.target.files[0])} />
            </label>
          </div>
          <input type="text" placeholder="or paste an image URL" value={cookieForm.image}
            onChange={e => handleCookieField("image", e.target.value)}
            style={{ marginTop: "8px" }} />
        </div>
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>In Stock</label>
          <input type="checkbox" checked={cookieForm.instock}
            onChange={e => handleCookieField("instock", e.target.checked)}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {cookieForm.instock ? "Available on the menu" : "Hidden from the menu"}
          </span>
        </div>
      </div>
    );
  }

  function FavoriteFormFields() {
    return (
      <div className="form-grid">
        <div className="field-wrapper"><label>Flavor Name</label>
          <input type="text" placeholder="e.g. Brown Butter Toffee" value={favoriteForm.name}
            onChange={e => handleFavoriteField("name", e.target.value)} required /></div>
        <div className="field-wrapper"><label>Carousel Order</label>
          <input type="number" placeholder="0" value={favoriteForm.sort_order}
            onChange={e => handleFavoriteField("sort_order", e.target.value)} /></div>
        <div className="field-wrapper full-width"><label>Description</label>
          <textarea placeholder="Marketing description shown in the carousel..." value={favoriteForm.description}
            onChange={e => handleFavoriteField("description", e.target.value)} required /></div>
        <div className="field-wrapper full-width">
          <label>Photo</label>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            {favoriteForm.image && (
              <img src={favoriteForm.image} alt="Preview"
                style={{ width: "56px", height: "56px", objectFit: "cover", borderRadius: "8px",
                  border: "1px solid rgba(201,150,58,0.3)" }} />
            )}
            <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0 }}>
              {favoriteImageUploading ? "Uploading..." : "Upload Photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                disabled={favoriteImageUploading}
                onChange={e => handleFavoriteImageUpload(e.target.files[0])} />
            </label>
          </div>
          <input type="text" placeholder="or paste an image URL" value={favoriteForm.image}
            onChange={e => handleFavoriteField("image", e.target.value)}
            style={{ marginTop: "8px" }} />
        </div>
      </div>
    );
  }

  function BundleFormFields() {
    return (
      <div className="form-grid">
        <div className="field-wrapper"><label>Bundle Name</label>
          <input type="text" placeholder="e.g. 8 Pack" value={bundleForm.name}
            onChange={e => handleBundleField("name", e.target.value)} required /></div>
        <div className="field-wrapper"><label>Category</label>
          <select value={bundleForm.category} onChange={e => handleBundleField("category", e.target.value)}>
            <option value="everyday">Everyday Box</option>
            <option value="sampler">Sampler Box</option>
            <option value="party">Party Pack</option>
            <option value="custom">Custom Box</option>
          </select></div>
        <div className="field-wrapper"><label>Cookie Quantity</label>
          <input type="number" placeholder="e.g. 8 (0 for custom)" value={bundleForm.quantity}
            onChange={e => handleBundleField("quantity", e.target.value)} /></div>
        <div className="field-wrapper"><label>Price ($)</label>
          <input type="number" step="0.01" placeholder="e.g. 26.00" value={bundleForm.price}
            onChange={e => handleBundleField("price", e.target.value)} required /></div>
        <div className="field-wrapper"><label>Savings ($)</label>
          <input type="number" step="0.01" placeholder="e.g. 2.00" value={bundleForm.savings}
            onChange={e => handleBundleField("savings", e.target.value)} /></div>
        <div className="field-wrapper"><label>Badge (optional)</label>
          <input type="text" placeholder="e.g. Most Popular" value={bundleForm.badge}
            onChange={e => handleBundleField("badge", e.target.value)} /></div>
        <div className="field-wrapper full-width"><label>Description</label>
          <textarea placeholder="Describe the bundle..." value={bundleForm.description}
            onChange={e => handleBundleField("description", e.target.value)} /></div>
        <div className="field-wrapper full-width" style={{ flexDirection: "row", alignItems: "center", gap: "12px" }}>
          <label style={{ marginBottom: 0 }}>Active</label>
          <input type="checkbox" checked={bundleForm.isActive}
            onChange={e => handleBundleField("isActive", e.target.checked)}
            style={{ width: "auto", accentColor: "var(--gold)" }} />
          <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
            {bundleForm.isActive ? "Visible on the menu" : "Hidden from customers"}
          </span>
        </div>
      </div>
    );
  }

  // Helper: is this user account currently locked?
  function isLocked(user) {
    if (!user.locked_until) return false;
    try {
      const lockedUntil = new Date(user.locked_until);
      return lockedUntil > new Date();
    } catch { return false; }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <main className="order-wrapper">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <h1 style={{ margin: 0 }}>Admin Panel</h1>
        <AdminNotificationBell token={token} />
      </div>
      <div className="order-form">


        {/* ── Revenue Dashboard ──────────────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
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


        {/* ── Pickup Settings ────────────────────────────────────────────────── */}
        {/* The ONE active pickup date + slot list customers see on the order
            form (GET /pickup-settings). No pickup date set = ordering shows
            as paused there, so make sure this stays current. */}
        <h2 style={{ color: "var(--gold)", marginTop: "36px" }}>Pickup Settings</h2>
        {pickupSettings && (
          <p style={{ color: "var(--muted)", fontSize: "0.88rem", marginBottom: "12px" }}>
            Currently live: {pickupSettings.next_pickup_date
              ? <><strong style={{ color: "var(--gold)" }}>{pickupSettings.next_pickup_date}</strong>
                  {" — "}{(pickupSettings.available_time_slots || []).length} slot(s):
                  {" "}{(pickupSettings.available_time_slots || []).join(", ") || "none"}</>
              : <span style={{ color: "#e07060" }}>no pickup date set — ordering is paused</span>}
          </p>
        )}
        <div className="daily-limit-panel">
          <div className="daily-limit-controls">
            <div className="field-wrapper" style={{ flexDirection: "row", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
              <label style={{ color: "var(--gold)", whiteSpace: "nowrap" }}>Next pickup date:</label>
              <input type="date" value={nextPickupDateInput}
                onChange={e => setNextPickupDateInput(e.target.value)}
                className="admin-datetime-input" />
            </div>

            <label style={{ color: "var(--gold)", fontSize: "0.85rem", display: "block", marginBottom: "6px" }}>
              Time slots:
            </label>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "10px" }}>
              {timeSlotsInput.length === 0 && (
                <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>No slots added yet.</span>
              )}
              {timeSlotsInput.map(slot => (
                <div key={slot} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span style={{ color: "var(--cream)" }}>{slot}</span>
                  <button type="button" className="admin-action-btn admin-delete-btn"
                    style={{ padding: "2px 10px", fontSize: "0.75rem" }}
                    onClick={() => handleRemoveSlot(slot)}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="field-wrapper" style={{ flexDirection: "row", alignItems: "center", gap: "10px", marginBottom: 0 }}>
              <input type="text" placeholder='e.g. "1:00-2:00 PM" (include AM/PM)'
                value={newSlotInput}
                onChange={e => setNewSlotInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleAddSlot(); } }}
                style={{ flex: 1 }} />
              <button type="button" className="admin-action-btn" onClick={handleAddSlot}>Add Slot</button>
            </div>

            <button className="admin-action-btn" style={{ marginTop: "14px" }} onClick={handleSavePickupSettings}>
              Save Pickup Settings
            </button>
          </div>
        </div>


        {/* ── All Orders ─────────────────────────────────────────────────────── */}
        <h2 style={{ color: "var(--gold)", marginTop: "36px" }}>All Orders</h2>
        {orders.length === 0 ? <p>No orders yet!</p> : (
          orders.map(order => (
            <div key={order.id} className="cart-item admin-order-row">
              <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                {/* Order number prominently displayed */}
                <span style={{ color: "var(--gold)", fontFamily: "var(--font-display)", fontWeight: 700 }}>
                  {order.order_number || `#${order.id}`}
                  {order.cancelled && <span style={{ color: "#e07060", marginLeft: "8px", fontSize: "0.75rem" }}>CANCELLED</span>}
                  {order.is_gift && <span style={{ marginLeft: "8px", fontSize: "0.82rem" }}>🎁 Gift{order.gift_recipient ? ` for ${order.gift_recipient}` : ""}</span>}
                </span>
                {order.is_gift && order.gift_message && (
                  <span style={{ color: "var(--muted)", fontSize: "0.78rem", fontStyle: "italic", display: "block", marginTop: "2px" }}>
                    "{order.gift_message}"
                  </span>
                )}
                <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                  {order.username} · {order.delivery || "pickup"}
                  {order.pickup_time ? ` (${order.pickup_time})` : ""}
                </span>
                <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>
                  {order.payment_method === "pay_at_pickup" ? "🤝 Pay at pickup" : "💳 Paid online"}
                  {order.pickup_date && ` · Booked ${order.pickup_date}`}
                  {order.pickup_time_window && ` (${order.pickup_time_window})`}
                </span>
                {order.official_pickup_datetime && (
                  <span style={{ color: "var(--gold)", fontSize: "0.82rem", fontWeight: 600 }}>
                    ✅ Official pickup: {new Date(order.official_pickup_datetime).toLocaleString(undefined, {
                      dateStyle: "medium", timeStyle: "short",
                    })}
                  </span>
                )}
                {/* Charge THIS amount on Square — total_due already has any reward discount + tax applied */}
                {typeof order.total_due === "number" && (
                  <span style={{ color: "var(--gold)", fontSize: "0.88rem", fontWeight: 700 }}>
                    💵 Charge on Square: ${order.total_due.toFixed(2)}
                    {order.reward_code && (
                      <span style={{ color: "var(--muted)", fontWeight: 500 }}>
                        {" "}(code {order.reward_code}, -${order.discount_applied?.toFixed(2)} discount applied)
                      </span>
                    )}
                  </span>
                )}
                {order.items && order.items.length > 0 ? order.items.map((item, i) => (
                  <span key={i} style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                    {item.bundle_name} · {item.flavor} · ${item.price.toFixed(2)}
                  </span>
                )) : (
                  <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                    {order.cookie} × {order.quanity}
                  </span>
                )}
              </div>
              {!order.cancelled && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <StatusBadge status={order.status || "Pending"} />
                  <select className="status-select" value={order.status || "Pending"}
                    onChange={e => handleUpdateStatus(order.id, e.target.value)}>
                    <option value="Pending">Pending</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Baking">Baking</option>
                    <option value="Ready">Ready</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              )}

              {/* ── Pickup lifecycle: pending -> confirmed -> picked_up ── */}
              {!order.cancelled && (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
                  <span style={{
                    fontSize: "0.72rem", fontWeight: 700, padding: "2px 10px", borderRadius: "50px",
                    color: order.pickup_status === "picked_up" ? "#22c55e" : order.pickup_status === "confirmed" ? "var(--gold)" : "var(--muted)",
                    background: order.pickup_status === "picked_up" ? "rgba(34,197,94,0.14)" : order.pickup_status === "confirmed" ? "rgba(201,150,58,0.14)" : "rgba(107,114,128,0.14)",
                  }}>
                    Pickup: {order.pickup_status === "picked_up" ? "Picked Up" : order.pickup_status === "confirmed" ? "Confirmed" : "Pending"}
                  </span>

                  {order.pickup_status !== "picked_up" && (
                    confirmingPickup === order.id ? (
                      <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                        <input type="datetime-local" className="admin-datetime-input"
                          value={officialPickupInput}
                          onChange={e => setOfficialPickupInput(e.target.value)} />
                        <button className="admin-action-btn" disabled={!officialPickupInput}
                          onClick={() => handlePickupStatusUpdate(order.id, "confirmed", officialPickupInput)}>
                          Save
                        </button>
                        <button className="admin-action-btn"
                          onClick={() => { setConfirmingPickup(null); setOfficialPickupInput(""); }}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button className="admin-action-btn" onClick={() => setConfirmingPickup(order.id)}>
                          {order.pickup_status === "confirmed" ? "Reschedule" : "Confirm Pickup"}
                        </button>
                        <button className="admin-action-btn" onClick={() => handlePickupStatusUpdate(order.id, "picked_up")}>
                          Mark Picked Up
                        </button>
                      </div>
                    )
                  )}
                </div>
              )}
              {order.cancelled && <StatusBadge status="Cancelled" />}
            </div>
          ))
        )}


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
                  ? "👑 Admin"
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


        {/* ── Cookie Flavor Management ────────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "36px" }}>
          <h2 style={{ color: "var(--gold)" }}>Cookie Flavors</h2>
          <button className="admin-action-btn"
            onClick={() => { setShowAddCookieForm(p => !p); setEditingCookie(null); setCookieForm(blankCookieForm); }}>
            {showAddCookieForm ? "Cancel" : "+ Add New Flavor"}
          </button>
        </div>
        {showAddCookieForm && (
          <div className="admin-cookie-panel">
            <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>New Cookie Flavor</h3>
            <form className="admin-cookie-form" onSubmit={handleAddCookie}>
              {CookieFormFields()}
              <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                <button type="submit">Add to Menu</button>
                <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                  onClick={() => { setShowAddCookieForm(false); setCookieForm(blankCookieForm); }}>Cancel</button>
              </div>
            </form>
          </div>
        )}
        {menuCookies.length === 0 ? <p>No cookie flavors yet!</p> : (
          menuCookies.map(cookie => (
            <div key={cookie.id}>
              {editingCookie === cookie.id ? (
                <div className="admin-cookie-panel">
                  <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing: {cookie.name}</h3>
                  <form className="admin-cookie-form" onSubmit={handleEditCookie}>
                    {CookieFormFields()}
                    <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                      <button type="submit">Save Changes</button>
                      <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                        onClick={() => { setEditingCookie(null); setCookieForm(blankCookieForm); }}>Cancel</button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="cart-item admin-cookie-row">
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div style={{ width: "48px", height: "48px", flexShrink: 0, borderRadius: "8px", overflow: "hidden" }}>
                      <CookieImage src={cookie.image} name={cookie.name} width={100} height={100} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                      <span style={{ color: "var(--cream)", fontWeight: 600 }}>{cookie.name}</span>
                      <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                        ${cookie.price.toFixed(2)} · {cookie.instock ? "In Stock" : "Out of Stock"}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0, fontSize: "0.78rem", padding: "4px 10px" }}>
                      {uploadingCookieId === cookie.id ? "Uploading..." : "Upload Image"}
                      <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                        disabled={uploadingCookieId === cookie.id}
                        onChange={e => handleRowImageUpload(cookie.id, e.target.files[0])} />
                    </label>
                    {/* Cookie of the Week feature button */}
                    {cookie.is_featured ? (
                      <span style={{ color: "var(--gold)", fontSize: "0.78rem" }}>⭐ Featured</span>
                    ) : (
                      <button className="admin-action-btn"
                        style={{ fontSize: "0.78rem", padding: "4px 10px" }}
                        onClick={() => handleFeatureCookie(cookie.id)}>
                        Feature
                      </button>
                    )}
                    <button className="admin-action-btn" onClick={() => startEditingCookie(cookie)}>Edit</button>
                    <button className="admin-action-btn admin-delete-btn"
                      onClick={() => handleDeleteCookie(cookie.id, cookie.name)}>
                      {deleteConfirmCookie === cookie.id ? `Sure? Delete ${cookie.name}?` : "Delete"}
                    </button>
                  </div>
                  {/* Tagline input for Cookie of the Week */}
                  {!cookie.is_featured && (
                    <input type="text" placeholder="Feature tagline (optional)"
                      value={featureTaglines[cookie.id] || ""}
                      onChange={e => setFeatureTaglines(prev => ({ ...prev, [cookie.id]: e.target.value }))}
                      style={{ marginTop: "6px", width: "100%", fontSize: "0.82rem", background: "var(--surface-2)",
                        border: "1px solid rgba(201,150,58,0.2)", borderRadius: "6px",
                        padding: "4px 8px", color: "var(--cream)" }}
                    />
                  )}
                </div>
              )}
            </div>
          ))
        )}


        {/* ── Fan Favorites (Home page carousel) ─────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "36px" }}>
          <h2 style={{ color: "var(--gold)" }}>Fan Favorites</h2>
          <button className="admin-action-btn"
            onClick={() => { setShowAddFavoriteForm(p => !p); setEditingFavorite(null); setFavoriteForm(blankFavoriteForm); }}>
            {showAddFavoriteForm ? "Cancel" : "+ Add New Favorite"}
          </button>
        </div>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "4px" }}>
          Shown in the rotating carousel on the homepage, in Carousel Order (lowest first).
        </p>
        {showAddFavoriteForm && (
          <div className="admin-cookie-panel">
            <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>New Fan Favorite</h3>
            <form className="admin-cookie-form" onSubmit={handleAddFavorite}>
              {FavoriteFormFields()}
              <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                <button type="submit">Add Favorite</button>
                <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                  onClick={() => { setShowAddFavoriteForm(false); setFavoriteForm(blankFavoriteForm); }}>Cancel</button>
              </div>
            </form>
          </div>
        )}
        {fanFavorites.length === 0 ? <p>No fan favorites yet!</p> : (
          fanFavorites.map(favorite => (
            <div key={favorite.id}>
              {editingFavorite === favorite.id ? (
                <div className="admin-cookie-panel">
                  <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing: {favorite.name}</h3>
                  <form className="admin-cookie-form" onSubmit={handleEditFavorite}>
                    {FavoriteFormFields()}
                    <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                      <button type="submit">Save Changes</button>
                      <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                        onClick={() => { setEditingFavorite(null); setFavoriteForm(blankFavoriteForm); }}>Cancel</button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="cart-item admin-cookie-row">
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div style={{ width: "48px", height: "48px", flexShrink: 0, borderRadius: "8px", overflow: "hidden" }}>
                      <CookieImage src={favorite.image} name={favorite.name} width={100} height={100} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                      <span style={{ color: "var(--cream)", fontWeight: 600 }}>{favorite.name}</span>
                      <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                        Order {favorite.sort_order}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0, fontSize: "0.78rem", padding: "4px 10px" }}>
                      {uploadingFavoriteId === favorite.id ? "Uploading..." : "Upload Image"}
                      <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                        disabled={uploadingFavoriteId === favorite.id}
                        onChange={e => handleRowFavoriteImageUpload(favorite.id, e.target.files[0])} />
                    </label>
                    <button className="admin-action-btn" onClick={() => startEditingFavorite(favorite)}>Edit</button>
                    {deleteConfirmFavorite === favorite.id ? (
                      <>
                        <button className="admin-action-btn admin-delete-btn"
                          onClick={() => handleDeleteFavorite(favorite.id)}>
                          Confirm Delete?
                        </button>
                        <button className="admin-action-btn" onClick={cancelDeleteFavorite}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button className="admin-action-btn admin-delete-btn"
                        onClick={() => handleDeleteFavorite(favorite.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))
        )}


        {/* ── Bundle Catalogue ────────────────────────────────────────────────── */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "40px" }}>
          <h2 style={{ color: "var(--gold)" }}>Bundle Catalogue</h2>
          <button className="admin-action-btn"
            onClick={() => { setShowAddBundleForm(p => !p); setEditingBundle(null); setBundleForm(blankBundleForm); }}>
            {showAddBundleForm ? "Cancel" : "+ Add New Bundle"}
          </button>
        </div>
        {showAddBundleForm && (
          <div className="admin-cookie-panel">
            <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>New Bundle</h3>
            <form className="admin-cookie-form" onSubmit={handleAddBundle}>
              {BundleFormFields()}
              <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                <button type="submit">Add Bundle</button>
                <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                  onClick={() => { setShowAddBundleForm(false); setBundleForm(blankBundleForm); }}>Cancel</button>
              </div>
            </form>
          </div>
        )}
        {["everyday", "sampler", "party", "custom"].map(cat => {
          const catBundles = bundles.filter(b => b.category === cat);
          if (!catBundles.length) return null;
          const labels = { everyday: "Everyday Boxes", sampler: "Sampler Boxes", party: "Party Packs", custom: "Custom Box" };
          return (
            <div key={cat}>
              <p style={{ color: "var(--gold)", fontSize: "0.85rem", textTransform: "uppercase",
                letterSpacing: "1px", marginTop: "20px", marginBottom: "8px" }}>{labels[cat]}</p>
              {catBundles.map(bundle => (
                <div key={bundle.id}>
                  {editingBundle === bundle.id ? (
                    <div className="admin-cookie-panel">
                      <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing: {bundle.name}</h3>
                      <form className="admin-cookie-form" onSubmit={handleEditBundle}>
                        {BundleFormFields()}
                        <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                          <button type="submit">Save Changes</button>
                          <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                            onClick={() => { setEditingBundle(null); setBundleForm(blankBundleForm); }}>Cancel</button>
                        </div>
                      </form>
                    </div>
                  ) : (
                    <div className="cart-item admin-cookie-row">
                      <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                        <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                          {bundle.name}
                          {bundle.badge && (
                            <span style={{ marginLeft: "8px", fontSize: "0.75rem",
                              background: "rgba(201,150,58,0.2)", color: "var(--gold)",
                              padding: "2px 10px", borderRadius: "50px" }}>{bundle.badge}</span>
                          )}
                        </span>
                        <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                          ${bundle.price.toFixed(2)} ·
                          {bundle.quantity > 0 ? ` ${bundle.quantity} cookies` : " Per cookie"} ·
                          {bundle.isActive
                            ? <span style={{ color: "#4caf70" }}> Active</span>
                            : <span style={{ color: "var(--muted)" }}> Hidden</span>}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <button className="admin-action-btn" onClick={() => handleToggleBundleActive(bundle)}>
                          {bundle.isActive ? "Hide" : "Show"}
                        </button>
                        <button className="admin-action-btn" onClick={() => startEditingBundle(bundle)}>Edit</button>
                        <button className="admin-action-btn admin-delete-btn" onClick={() => handleDeleteBundle(bundle.id)}>
                          {deleteConfirmBundle === bundle.id ? `Sure? Delete ${bundle.name}?` : "Delete"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}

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
              <div style={{ color: "var(--muted)", fontSize: "0.82rem" }}>
                📧 {inq.email} · 📱 {inq.phone}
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

        {/* ── Reward Redemptions ─────────────────────────────────────────────
            Support/cost-tracking view of every code issued via /rewards/redeem.
            "Estimated cost" uses each tier's dollar cap since percent-off
            discounts vary by order — see tier_cost() in main.py.
        ──────────────────────────────────────────────────────────────────── */}
        <h2 style={{ color: "var(--gold)", marginTop: "40px" }}>Reward Redemptions</h2>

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
    </main>
  );
}

export default Admin;
