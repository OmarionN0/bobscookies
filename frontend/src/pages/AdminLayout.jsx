// AdminLayout.jsx — persistent sidebar nav wrapping every /admin/* page.
// /admin (bare) redirects to /admin/orders in App.jsx's route config.

import { NavLink, Outlet } from "react-router-dom";
import AdminNotificationBell from "../components/AdminNotificationBell";

const NAV_LINKS = [
  { to: "/admin/orders",          label: "Orders" },
  { to: "/admin/pickup-settings", label: "Pickup Settings" },
  { to: "/admin/locations",       label: "Locations" },
  { to: "/admin/rewards",         label: "Rewards" },
  { to: "/admin/menu",            label: "Menu" },
  { to: "/admin/promo-codes",     label: "Promo Codes" },
  { to: "/admin/comments",        label: "Comments" },
  { to: "/admin/tiktok",          label: "TikTok Feed" },
  { to: "/admin/business",        label: "Business" },
  { to: "/admin/inventory",       label: "Inventory" },
];

function AdminLayout({ token }) {
  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-sidebar-header">
          <span className="admin-sidebar-title">Admin Panel</span>
          <AdminNotificationBell token={token} />
        </div>
        <nav className="admin-sidebar-nav">
          {NAV_LINKS.map(link => (
            <NavLink key={link.to} to={link.to}
              className={({ isActive }) => `admin-sidebar-link${isActive ? " admin-sidebar-link-active" : ""}`}>
              {link.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="admin-content">
        <Outlet />
      </div>
    </div>
  );
}

export default AdminLayout;
