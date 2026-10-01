// ProfileCookieIcon — replaces the 👤 in the navbar dropdown trigger.
// Glows brighter the closer a user's points get to the 4000pt VIP tier
// (kept in sync with REWARD_TIERS in main.py / TIERS in Rewards.jsx), and
// gets a distinct sparkling glow once they hit it.

const GLOW_MAX_POINTS = 4000;

function ProfileCookieIcon({ points = 0 }) {
  const glow  = Math.min(Math.max(points, 0) / GLOW_MAX_POINTS, 1);
  const isVIP = points >= GLOW_MAX_POINTS;

  return (
    <img
      src="/images/brand/bobs-cookie.png"
      alt=""
      className={`profile-cookie-icon${isVIP ? " profile-cookie-icon-vip" : ""}`}
      style={{ "--glow": glow }}
      title={isVIP ? "Cookie Legend!" : `${points} points`}
    />
  );
}

export default ProfileCookieIcon;
