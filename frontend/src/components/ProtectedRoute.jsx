import { Navigate } from "react-router-dom";

// ProtectedRoute — guards pages that require authentication.
//
// Props:
//   token     — JWT token from App.jsx; null means not logged in
//   adminOnly — if true, the user must also be an admin
//   isAdmin   — whether the logged-in user has admin privileges
//   children  — the page component to render if all checks pass
//
// Redirect rules:
//   No token             → /login
//   Token but not admin  → /  (home, with no error exposed)

function ProtectedRoute({ token, children, adminOnly = false, isAdmin = false }) {
  // Not logged in at all — send to login
  if (!token) {
    return <Navigate to="/login" />;
  }

  // Logged in but route requires admin and user is not one
  if (adminOnly && !isAdmin) {
    return <Navigate to="/" />;
  }

  // All checks passed — render the protected page
  return children;
}

export default ProtectedRoute;
