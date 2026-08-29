// AdminTikTok.jsx — manage which TikTok videos appear in the homepage feed
// (below Fan Favorites). Add a video's URL, reorder with Feed Order (lowest
// first, same convention as Fan Favorites' Carousel Order), remove any time.
// Each video's oEmbed preview is fetched and cached the moment it's added, so
// a bad URL is caught here instead of silently never showing up on Home.jsx.

import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminTikTok({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - TikTok"; }, []);

  const [adminMsg, setAdminMsg] = useState("");

  const [videos, setVideos]           = useState([]);
  const [editingVideo, setEditingVideo] = useState(null);
  const [deleteConfirmVideo, setDeleteConfirmVideo] = useState(null);
  const blankVideoForm = { url: "", sort_order: "0" };
  const [videoForm, setVideoForm]     = useState(blankVideoForm);
  const [showAddVideoForm, setShowAddVideoForm] = useState(false);
  const [saving, setSaving]           = useState(false);

  useEffect(() => { fetchVideos(); }, []);

  function fetchVideos() {
    fetch(`${API}/admin/tiktok?token=${token}`)
      .then(r => r.json()).then(d => setVideos(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load videos. Check your connection and try refreshing."));
  }

  function handleVideoField(f, v) { setVideoForm(p => ({ ...p, [f]: v })); }

  function handleAddVideo(e) {
    e.preventDefault();
    setSaving(true);
    fetch(`${API}/admin/tiktok?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: videoForm.url, sort_order: parseInt(videoForm.sort_order) || 0 }),
    }).then(r => r.json()).then(d => {
      setSaving(false);
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setVideoForm(blankVideoForm); setShowAddVideoForm(false); fetchVideos();
    })
      .catch(() => { setSaving(false); setAdminMsg("Could not add the video. Please try again."); });
  }

  function startEditingVideo(video) {
    setEditingVideo(video.id);
    setVideoForm({ url: video.url, sort_order: String(video.sort_order) });
    setShowAddVideoForm(false);
  }

  function handleEditVideo(e) {
    e.preventDefault();
    setSaving(true);
    fetch(`${API}/admin/tiktok/${editingVideo}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: videoForm.url, sort_order: parseInt(videoForm.sort_order) || 0 }),
    }).then(r => r.json()).then(d => {
      setSaving(false);
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setEditingVideo(null); setVideoForm(blankVideoForm); fetchVideos();
    })
      .catch(() => { setSaving(false); setAdminMsg("Could not save changes. Please try again."); });
  }

  function handleDeleteVideo(id) {
    // First click just arms the confirmation, same two-step pattern used
    // for Fan Favorites/Locations — the DELETE only fires on the second click.
    if (deleteConfirmVideo !== id) {
      setDeleteConfirmVideo(id);
      return;
    }
    fetch(`${API}/admin/tiktok/${id}?token=${token}`, { method: "DELETE" })
      .then(r => r.json()).then(d => {
        if (d.error) { setAdminMsg(d.error); return; }
        showToast(d.message); setDeleteConfirmVideo(null);
        setVideos(p => p.filter(v => v.id !== id));
      })
      .catch(() => { setDeleteConfirmVideo(null); setAdminMsg("Could not remove the video. Please try again."); });
  }

  function VideoFormFields() {
    return (
      <div className="form-grid">
        <div className="field-wrapper full-width"><label>TikTok Video URL</label>
          <input type="url" placeholder="https://www.tiktok.com/@bobscookies.co/video/..." value={videoForm.url}
            onChange={e => handleVideoField("url", e.target.value)} required /></div>
        <div className="field-wrapper"><label>Feed Order</label>
          <input type="number" placeholder="0" value={videoForm.sort_order}
            onChange={e => handleVideoField("sort_order", e.target.value)} /></div>
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ margin: 0 }}>TikTok Feed</h1>
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "8px" }}>
        Videos shown in the TikTok section on the homepage, below Fan Favorites. Paste a video's URL from TikTok's
        Share menu — up to 6 are shown, in Feed Order (lowest first).
      </p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
        <h2 style={{ color: "var(--gold)", margin: 0 }}>Videos</h2>
        <button className="admin-action-btn"
          onClick={() => { setShowAddVideoForm(p => !p); setEditingVideo(null); setVideoForm(blankVideoForm); }}>
          {showAddVideoForm ? "Cancel" : "+ Add Video"}
        </button>
      </div>

      {showAddVideoForm && (
        <div className="admin-cookie-panel">
          <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>New Video</h3>
          <form className="admin-cookie-form" onSubmit={handleAddVideo}>
            {VideoFormFields()}
            <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
              <button type="submit" disabled={saving}>{saving ? "Adding..." : "Add Video"}</button>
              <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                onClick={() => { setShowAddVideoForm(false); setVideoForm(blankVideoForm); }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {videos.length === 0 ? <p>No TikTok videos yet — add one to start the homepage feed.</p> : (
        videos.map(video => (
          <div key={video.id}>
            {editingVideo === video.id ? (
              <div className="admin-cookie-panel">
                <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing Video</h3>
                <form className="admin-cookie-form" onSubmit={handleEditVideo}>
                  {VideoFormFields()}
                  <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                    <button type="submit" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</button>
                    <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                      onClick={() => { setEditingVideo(null); setVideoForm(blankVideoForm); }}>Cancel</button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="cart-item admin-cookie-row">
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{ width: "48px", height: "48px", flexShrink: 0, borderRadius: "8px",
                    overflow: "hidden", background: "var(--surface-2)" }}>
                    {video.thumbnail_url && (
                      <img src={video.thumbnail_url} alt="" width={48} height={48}
                        style={{ objectFit: "cover", width: "100%", height: "100%" }} />
                    )}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                    <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                      {video.title || video.url}
                    </span>
                    <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                      Order {video.sort_order}
                      {video.author_name ? ` · ${video.author_name}` : ""}
                      {!video.embed_html && (
                        <span style={{ color: "#e0a33e" }}> · Couldn't preview — check the URL</span>
                      )}
                    </span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                  <button className="admin-action-btn" onClick={() => startEditingVideo(video)}>Edit</button>
                  {deleteConfirmVideo === video.id ? (
                    <>
                      <button className="admin-action-btn admin-delete-btn"
                        onClick={() => handleDeleteVideo(video.id)}>
                        Confirm Delete?
                      </button>
                      <button className="admin-action-btn" onClick={() => setDeleteConfirmVideo(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button className="admin-action-btn admin-delete-btn"
                      onClick={() => handleDeleteVideo(video.id)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))
      )}

      {adminMsg && <p className="confirmation" style={{ marginTop: "20px" }}>{adminMsg}</p>}
    </div>
  );
}

export default AdminTikTok;
