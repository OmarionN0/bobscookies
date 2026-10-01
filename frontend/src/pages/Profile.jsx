import { useState, useEffect } from "react";
import ProfileSkeleton from "../components/ProfileSkeleton";
import usePushNotifications from "../hooks/usePushNotifications";
import Icon from "../components/Icon";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function Profile({ token }) {
  const [saveUser, setSaveUser]     = useState(null);
  const [newEmail, setNewEmail]     = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPhone, setNewPhone]     = useState("");
  const [updateMsg, setUpdateMsg]   = useState("");
  const [codeCopied, setCodeCopied] = useState(false);

  const { permission, subscribed, loading: pushLoading, error: pushError, subscribe, unsubscribe }
    = usePushNotifications(token);

  useEffect(() => { document.title = "Bob's Cookies | My Profile"; }, []);

  useEffect(() => {
    fetch(`${API}/me?token=${token}`)
      .then(res => res.json())
      .then(data => setSaveUser(data))
      .catch(() => setSaveUser({}));
  }, []);

  function handleUpdate(field) {
    const updateData = {};
    if (field === "email")    updateData.email       = newEmail;
    if (field === "phone")    updateData.phonenumber = newPhone;
    if (field === "password") updateData.password    = newPassword;
    fetch(`${API}/me/update?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updateData),
    })
      .then(res => res.json())
      .then(data => setUpdateMsg(data.message));
  }

  function copyReferralCode() {
    if (!saveUser?.referral_code) return;
    navigator.clipboard.writeText(saveUser.referral_code).then(() => {
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    });
  }

  const isBirthday = (() => {
    if (!saveUser?.birthday) return false;
    const today = new Date();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    return saveUser.birthday === `${mm}-${dd}`;
  })();

  return (
    <main className="order-wrapper page-transition">
      {/* .order-wrapper lays its direct children out in a row by default
          (same note as OrderHistory.jsx / Rewards.jsx) — grouping the
          heading and content into one child keeps them stacked instead of
          side-by-side, which previously left the heading detached to the
          left of the page. */}
      <div className="profile-page">
        <h1>My Profile</h1>

        {!saveUser ? (
          <ProfileSkeleton />
        ) : (
          <div className="order-form">

            {isBirthday && (
            <div className="birthday-banner">
              <p>🎂 Happy Birthday! Your birthday discount is active today. Enjoy 20% off your next order!</p>
            </div>
          )}

          <p>Username: {saveUser.username}</p>
          <p>Email: {saveUser.email}</p>
          <p>Phone: {saveUser.phonenumber}</p>
          {saveUser.birthday && (
            <p>Birthday on file: {saveUser.birthday} 🎂</p>
          )}

          <div className="field-wrapper">
            <label>Change Email</label>
            <input type="email" placeholder="New email" value={newEmail}
              onChange={e => setNewEmail(e.target.value)} />
            <button onClick={() => handleUpdate("email")}>Update Email</button>
          </div>

          <div className="field-wrapper">
            <label>Change Phone</label>
            <input type="text" placeholder="New phone number" value={newPhone}
              onChange={e => setNewPhone(e.target.value)} />
            <button onClick={() => handleUpdate("phone")}>Update Phone</button>
          </div>

          <div className="field-wrapper">
            <label>Change Password</label>
            <input type="password" placeholder="New password" value={newPassword}
              onChange={e => setNewPassword(e.target.value)} />
            <button onClick={() => handleUpdate("password")}>Update Password</button>
          </div>

          {updateMsg && <p className="confirmation">{updateMsg}</p>}
          <p>Points: {saveUser.points}</p>

          {/* ── Referral Code ── */}
          {saveUser.referral_code && (
            <div className="referral-box">
              <h3>Your Referral Code</h3>
              <p style={{ color: "var(--muted)", fontSize: "0.88rem", textAlign: "left", marginBottom: "8px" }}>
                Share this code with a friend. When they enter it at checkout you both get 100 bonus points!
              </p>
              <div className="referral-code-display">{saveUser.referral_code}</div>
              <br />
              <button className="copy-btn" onClick={copyReferralCode} style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                {codeCopied ? "Copied!" : (<><Icon name="copy" size={14} /> Copy Code</>)}
              </button>
            </div>
          )}

          {/* ── Push Notification Settings ─────────────────────────────────── */}
          {"Notification" in window && (
            <div className="push-settings-box">
              <h3>Order Notifications</h3>
              <p style={{ color: "var(--muted)", fontSize: "0.88rem", textAlign: "left", marginBottom: "12px" }}>
                Get notified when your order is baking, ready for pickup, or delivered.
              </p>

              {permission === "denied" ? (
                <p style={{ color: "#e07060", fontSize: "0.88rem" }}>
                  Notifications are blocked in your browser settings.
                  To enable, click the lock icon in your address bar.
                </p>
              ) : subscribed ? (
                <div>
                  <p style={{ color: "#22c55e", fontSize: "0.88rem", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                    <Icon name="circle-check" size={15} /> Notifications are enabled
                  </p>
                  <button className="copy-btn" onClick={unsubscribe} disabled={pushLoading}>
                    Turn Off Notifications
                  </button>
                </div>
              ) : (
                <div>
                  <p style={{ color: "var(--muted)", fontSize: "0.88rem", marginBottom: "10px" }}>
                    Notifications are off. Enable to get order updates instantly.
                  </p>
                  <button className="copy-btn" onClick={subscribe} disabled={pushLoading} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    {pushLoading ? "Setting up..." : (<><Icon name="bell" size={14} /> Enable Notifications</>)}
                  </button>
                </div>
              )}

              {pushError && (
                <p style={{ color: "#e07060", fontSize: "0.82rem", marginTop: "8px" }}>{pushError}</p>
              )}
            </div>
          )}

          </div>
        )}
      </div>
    </main>
  );
}

export default Profile;
