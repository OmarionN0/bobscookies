// AdminTikTok.jsx — manage the clips/slideshows shown in the homepage TikTok
// section (below Fan Favorites). Each entry is either an uploaded video FILE
// or a set of uploaded photos (for a TikTok "Photo Mode" slideshow) — not a
// pasted TikTok URL. TikTok's own oEmbed widget can't be autoplayed, looped,
// or restyled to match the site (no JS API, no play/pause/ended events; this
// was confirmed by testing the embed directly), so the actual display comes
// from a native <video loop autoplay> or an auto-advancing photo carousel,
// using the same media Bob already posted to TikTok. The TikTok URL is kept
// only as an optional "View on TikTok" link.

import { useState, useEffect } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

function AdminTikTok({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - TikTok"; }, []);

  const [adminMsg, setAdminMsg] = useState("");

  const [videos, setVideos]           = useState([]);
  const [editingVideo, setEditingVideo] = useState(null);
  const [deleteConfirmVideo, setDeleteConfirmVideo] = useState(null);
  const blankVideoForm = { video_url: "", photo_urls: [], tiktok_url: "", caption: "", sort_order: "0" };
  const [videoForm, setVideoForm]     = useState(blankVideoForm);
  const [showAddVideoForm, setShowAddVideoForm] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [photosUploading, setPhotosUploading] = useState(false);
  const [saving, setSaving]           = useState(false);

  useEffect(() => { fetchVideos(); }, []);

  function fetchVideos() {
    fetch(`${API}/admin/tiktok?token=${token}`)
      .then(r => r.json()).then(d => setVideos(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load videos. Check your connection and try refreshing."));
  }

  function handleVideoField(f, v) { setVideoForm(p => ({ ...p, [f]: v })); }

  function handleVideoFileUpload(file) {
    if (!file) return;
    setVideoUploading(true);
    const body = new FormData();
    body.append("file", file);
    fetch(`${API}/admin/upload-video?token=${token}`, { method: "POST", body })
      .then(r => r.json())
      .then(d => {
        setVideoUploading(false);
        if (d.error) { setAdminMsg(d.error); return; }
        handleVideoField("video_url", d.url);
      })
      .catch(() => { setVideoUploading(false); setAdminMsg("Upload failed. Please try again."); });
  }

  // Uploads each selected photo (a TikTok "Photo Mode" post is a slideshow of
  // several) one at a time via the existing image-upload endpoint, appending
  // each URL onto the form's photo list in the order they were picked.
  function handlePhotoFilesUpload(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    setPhotosUploading(true);
    let uploaded = [];
    let failed = false;
    const uploadNext = (i) => {
      if (i >= files.length) {
        setPhotosUploading(false);
        if (uploaded.length) setVideoForm(p => ({ ...p, photo_urls: [...p.photo_urls, ...uploaded] }));
        if (failed) setAdminMsg("Some photos failed to upload. Please try those again.");
        return;
      }
      const body = new FormData();
      body.append("file", files[i]);
      fetch(`${API}/admin/upload-image?token=${token}`, { method: "POST", body })
        .then(r => r.json())
        .then(d => {
          if (d.error) { failed = true; } else { uploaded.push(d.url); }
          uploadNext(i + 1);
        })
        .catch(() => { failed = true; uploadNext(i + 1); });
    };
    uploadNext(0);
  }

  function removePhoto(url) {
    setVideoForm(p => ({ ...p, photo_urls: p.photo_urls.filter(u => u !== url) }));
  }

  function handleAddVideo(e) {
    e.preventDefault();
    if (!videoForm.video_url && videoForm.photo_urls.length === 0) {
      setAdminMsg("Upload a video file or at least one photo first."); return;
    }
    setSaving(true);
    fetch(`${API}/admin/tiktok?token=${token}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...videoForm, sort_order: parseInt(videoForm.sort_order) || 0 }),
    }).then(r => r.json()).then(d => {
      setSaving(false);
      if (d.error) { setAdminMsg(d.error); return; }
      showToast(d.message); setVideoForm(blankVideoForm); setShowAddVideoForm(false); fetchVideos();
    })
      .catch(() => { setSaving(false); setAdminMsg("Could not add the video. Please try again."); });
  }

  function startEditingVideo(video) {
    setEditingVideo(video.id);
    setVideoForm({
      video_url: video.video_url || "", photo_urls: video.photo_urls || [],
      tiktok_url: video.tiktok_url || "",
      caption: video.caption || "", sort_order: String(video.sort_order),
    });
    setShowAddVideoForm(false);
  }

  function handleEditVideo(e) {
    e.preventDefault();
    if (!videoForm.video_url && videoForm.photo_urls.length === 0) {
      setAdminMsg("A video file or at least one photo is required."); return;
    }
    setSaving(true);
    fetch(`${API}/admin/tiktok/${editingVideo}?token=${token}`, {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...videoForm, sort_order: parseInt(videoForm.sort_order) || 0 }),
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
        <div className="field-wrapper full-width">
          <label>Video File</label>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0 }}>
              {videoUploading ? "Uploading..." : videoForm.video_url ? "Replace Video" : "Upload Video"}
              <input type="file" accept="video/mp4,video/quicktime,video/webm" style={{ display: "none" }}
                disabled={videoUploading}
                onChange={e => handleVideoFileUpload(e.target.files[0])} />
            </label>
            {videoForm.video_url && !videoUploading && (
              <>
                <video src={videoForm.video_url} muted playsInline
                  style={{ width: "64px", height: "64px", objectFit: "cover", borderRadius: "8px" }} />
                <button type="button" className="admin-action-btn admin-delete-btn"
                  onClick={() => handleVideoField("video_url", "")}>Remove</button>
              </>
            )}
          </div>
        </div>

        <div className="field-wrapper full-width">
          <label>Photos (for a TikTok "Photo Mode" slideshow, instead of a video)</label>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0 }}>
              {photosUploading ? "Uploading..." : "Add Photos"}
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple style={{ display: "none" }}
                disabled={photosUploading}
                onChange={e => { handlePhotoFilesUpload(e.target.files); e.target.value = ""; }} />
            </label>
            {videoForm.photo_urls.map(url => (
              <div key={url} style={{ position: "relative" }}>
                <img src={url} alt="" width={48} height={48}
                  style={{ objectFit: "cover", borderRadius: "8px", display: "block" }} />
                <button type="button" onClick={() => removePhoto(url)}
                  title="Remove this photo"
                  style={{ position: "absolute", top: "-6px", right: "-6px", width: "18px", height: "18px",
                    borderRadius: "50%", background: "var(--gold)", color: "var(--bg)", border: "none",
                    fontSize: "0.7rem", lineHeight: 1, cursor: "pointer", padding: 0 }}>
                  ✕
                </button>
              </div>
            ))}
          </div>
          {videoForm.photo_urls.length > 0 && (
            <span style={{ color: "var(--muted)", fontSize: "0.78rem" }}>
              {videoForm.photo_urls.length} photo{videoForm.photo_urls.length !== 1 ? "s" : ""} — shown in this order, auto-advancing
            </span>
          )}
        </div>

        <div className="field-wrapper full-width"><label>TikTok URL (optional)</label>
          <input type="url" placeholder="https://www.tiktok.com/@bobscookie.co/video/..." value={videoForm.tiktok_url}
            onChange={e => handleVideoField("tiktok_url", e.target.value)} /></div>
        <div className="field-wrapper full-width"><label>Caption (optional)</label>
          <input type="text" placeholder="Shown under the video on the homepage" value={videoForm.caption}
            onChange={e => handleVideoField("caption", e.target.value)} /></div>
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
        Clips shown in the TikTok section on the homepage, below Fan Favorites. Upload the same video file you posted
        to TikTok, or — for a "Photo Mode" post — the same photos, in order. Up to 6 entries are shown, in Feed Order
        (lowest first); videos loop automatically and photo sets auto-advance.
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
              <button type="submit" disabled={saving || videoUploading || photosUploading}>{saving ? "Adding..." : "Add Video"}</button>
              <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                onClick={() => { setShowAddVideoForm(false); setVideoForm(blankVideoForm); }}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {videos.length === 0 ? <p>No videos yet — add one to start the homepage feed.</p> : (
        videos.map(video => (
          <div key={video.id}>
            {editingVideo === video.id ? (
              <div className="admin-cookie-panel">
                <h3 style={{ color: "var(--gold-light)", marginBottom: "16px" }}>Editing Video</h3>
                <form className="admin-cookie-form" onSubmit={handleEditVideo}>
                  {VideoFormFields()}
                  <div style={{ display: "flex", gap: "12px", marginTop: "16px" }}>
                    <button type="submit" disabled={saving || videoUploading || photosUploading}>{saving ? "Saving..." : "Save Changes"}</button>
                    <button type="button" style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
                      onClick={() => { setEditingVideo(null); setVideoForm(blankVideoForm); }}>Cancel</button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="cart-item admin-cookie-row">
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  {video.video_url ? (
                    <video src={video.video_url} muted playsInline
                      style={{ width: "48px", height: "48px", flexShrink: 0, borderRadius: "8px",
                        objectFit: "cover", background: "var(--surface-2)" }} />
                  ) : (
                    <img src={video.photo_urls?.[0]} alt="" width={48} height={48}
                      style={{ flexShrink: 0, borderRadius: "8px", objectFit: "cover", background: "var(--surface-2)" }} />
                  )}
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", textAlign: "left" }}>
                    <span style={{ color: "var(--cream)", fontWeight: 600 }}>
                      {video.caption || `${video.video_url ? "Video" : "Slideshow"} #${video.id}`}
                    </span>
                    <span style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
                      Order {video.sort_order}
                      {!video.video_url && video.photo_urls?.length > 0 && (
                        <> · {video.photo_urls.length} photo{video.photo_urls.length !== 1 ? "s" : ""}</>
                      )}
                      {video.tiktok_url && (
                        <>
                          {" · "}
                          <a href={video.tiktok_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--gold)" }}>
                            View on TikTok
                          </a>
                        </>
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
