// CookieCardSkeleton — shimmer placeholder matching the size of a CookieCard.
// Shown while the menu page is loading cookie data from the backend.

import Skeleton from "./Skeleton";

function CookieCardSkeleton() {
  return (
    <div className="card-wrapper skeleton-card">
      {/* Image placeholder at the top */}
      <Skeleton height="160px" style={{ borderRadius: "calc(var(--radius) - 2px) calc(var(--radius) - 2px) 0 0" }} />
      <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
        {/* Cookie name */}
        <Skeleton height="20px" width="70%" />
        {/* Price badge */}
        <Skeleton height="16px" width="40%" rounded />
      </div>
    </div>
  );
}

export default CookieCardSkeleton;
