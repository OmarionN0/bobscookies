// OrderSkeleton — shimmer placeholder matching an order history card.

import Skeleton from "./Skeleton";

function OrderSkeleton() {
  return (
    <div className="order-history-card">
      {/* Header row: order number + status badge */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
        <Skeleton height="18px" width="100px" />
        <Skeleton height="22px" width="70px" rounded />
      </div>
      {/* Status message */}
      <Skeleton height="14px" width="80%" />
      {/* Line items */}
      <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
        <Skeleton height="14px" />
        <Skeleton height="14px" width="60%" />
      </div>
      {/* Meta */}
      <Skeleton height="12px" width="40%" style={{ marginTop: "10px" }} />
    </div>
  );
}

export default OrderSkeleton;
