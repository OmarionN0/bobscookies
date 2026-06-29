// ProfileSkeleton — shimmer placeholder matching the profile info card.

import Skeleton from "./Skeleton";

function ProfileSkeleton() {
  return (
    <div className="order-form">
      {/* Username, email, phone rows */}
      {[...Array(3)].map((_, i) => (
        <div key={i} style={{ marginBottom: "16px" }}>
          <Skeleton height="12px" width="80px" style={{ marginBottom: "6px" }} />
          <Skeleton height="18px" width="60%" />
        </div>
      ))}
      {/* Points display */}
      <Skeleton height="24px" width="120px" rounded style={{ margin: "16px 0" }} />
      {/* Field groups */}
      {[...Array(3)].map((_, i) => (
        <div key={i} className="field-wrapper" style={{ marginBottom: "20px" }}>
          <Skeleton height="12px" width="100px" />
          <Skeleton height="40px" style={{ marginTop: "6px" }} />
          <Skeleton height="36px" width="130px" rounded style={{ marginTop: "8px" }} />
        </div>
      ))}
    </div>
  );
}

export default ProfileSkeleton;
