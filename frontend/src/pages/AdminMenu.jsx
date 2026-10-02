// AdminMenu.jsx — Cookie Flavors, Fan Favorites, Bundle Catalogue.
// Split out of the old monolithic Admin.jsx (2026-08-20).

import { useState, useEffect } from "react";
import CookieImage from "../components/CookieImage";
import ImageCropModal from "../components/ImageCropModal";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// One crop per box shape a photo actually gets displayed in: 4:3 for the
// Menu card / homepage showcase, then square for the admin list thumbnail
// and the Bundles flavor picker.
const CROP_STEPS = [
  { key: "image", aspect: 4 / 3, label: "Card photo — Menu card & homepage" },
  { key: "image_square", aspect: 1, label: "Thumbnail — admin list & Bundles picker" },
];

function AdminMenu({ token, showToast }) {
  useEffect(() => { document.title = "Bob's Cookies | Admin - Menu"; }, []);

  const [adminMsg, setAdminMsg] = useState("");

  const [menuCookies, setMenuCookies]     = useState([]);
  const [editingCookie, setEditingCookie] = useState(null);
  const [deleteConfirmCookie, setDeleteConfirmCookie] = useState(null);
  const blankCookieForm = { name: "", description: "", price: "", allergens: "", image: "", image_square: "", instock: true };
  const [cookieForm, setCookieForm]       = useState(blankCookieForm);
  const [showAddCookieForm, setShowAddCookieForm] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [uploadingCookieId, setUploadingCookieId] = useState(null);
  // Crop-before-upload — holds the picked file's object URL plus the
  // original upload handler to resume once the admin confirms a crop.
  const [cropState, setCropState] = useState(null);
  // Cookie of the Week tagline, per cookie id, staged before "Feature" is clicked.
  const [featureTaglines, setFeatureTaglines] = useState({});

  // ── Fan Favorites (homepage carousel) ──────────────────────────────────────
  const [fanFavorites, setFanFavorites]     = useState([]);
  const [editingFavorite, setEditingFavorite] = useState(null);
  const [deleteConfirmFavorite, setDeleteConfirmFavorite] = useState(null);
  const blankFavoriteForm = { name: "", description: "", image: "", image_square: "", sort_order: "0" };
  const [favoriteForm, setFavoriteForm]     = useState(blankFavoriteForm);
  const [showAddFavoriteForm, setShowAddFavoriteForm] = useState(false);
  const [favoriteImageUploading, setFavoriteImageUploading] = useState(false);
  const [uploadingFavoriteId, setUploadingFavoriteId] = useState(null);

  const [bundles, setBundles]             = useState([]);
  const [editingBundle, setEditingBundle] = useState(null);
  const [deleteConfirmBundle, setDeleteConfirmBundle] = useState(null);
  const blankBundleForm = { name: "", quantity: "", price: "", savings: "0", sort_order: "0",
    description: "", isActive: true, isSpecial: false, category: "everyday", badge: "" };
  const [bundleForm, setBundleForm]       = useState(blankBundleForm);
  const [showAddBundleForm, setShowAddBundleForm] = useState(false);

  useEffect(() => {
    fetchMenuCookies(); fetchFanFavorites(); fetchBundles();
  }, []);

  function fetchMenuCookies() {
    fetch(`${API}/cookies`)
      .then(r => r.json()).then(d => setMenuCookies(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load cookies. Check your connection and try refreshing."));
  }
  function fetchFanFavorites() {
    fetch(`${API}/fan-favorites`)
      .then(r => r.json()).then(d => setFanFavorites(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load fan favorites. Check your connection and try refreshing."));
  }
  function fetchBundles() {
    fetch(`${API}/admin/bundles?token=${token}`)
      .then(r => r.json()).then(d => setBundles(Array.isArray(d) ? d : []))
      .catch(() => setAdminMsg("Could not load bundles. Check your connection and try refreshing."));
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

  // ── Crop-before-upload ──────────────────────────────────────────────────────
  // Every photo picker below opens this crop step first instead of uploading
  // the raw file straight away; onDone receives the cropped result and is
  // whatever the original upload handler for that picker was.
  function openCropForFile(file, onDone) {
    if (!file) return;
    setCropState({ previewUrl: URL.createObjectURL(file), fileName: file.name, onDone });
  }
  function closeCrop() {
    if (cropState) URL.revokeObjectURL(cropState.previewUrl);
    setCropState(null);
  }
  function handleCropConfirm(croppedFiles) {
    const { onDone, previewUrl } = cropState;
    URL.revokeObjectURL(previewUrl);
    setCropState(null);
    onDone(croppedFiles);
  }

  // Uploads both crops from one ImageCropModal result and merges their
  // Cloudinary URLs into the shape the cookie/favorite save endpoints expect.
  function uploadCroppedPhotos(croppedFiles) {
    const uploadOne = file => {
      const body = new FormData();
      body.append("file", file);
      return fetch(`${API}/admin/upload-image?token=${token}`, { method: "POST", body }).then(r => r.json());
    };
    return Promise.all([uploadOne(croppedFiles.image), uploadOne(croppedFiles.image_square)])
      .then(([imageResult, squareResult]) => {
        if (imageResult.error) return { error: imageResult.error };
        if (squareResult.error) return { error: squareResult.error };
        return { url: imageResult.url, image_square_url: squareResult.url };
      });
  }

  // ── Cookie flavor management ───────────────────────────────────────────────
  function handleCookieField(f, v) { setCookieForm(p => ({ ...p, [f]: v })); }

  function handleCookieImageUpload(croppedFiles) {
    setImageUploading(true);
    uploadCroppedPhotos(croppedFiles)
      .then(d => {
        setImageUploading(false);
        if (d.error) { setAdminMsg(d.error); return; }
        handleCookieField("image", d.url);
        handleCookieField("image_square", d.image_square_url);
      })
      .catch(() => { setImageUploading(false); setAdminMsg("Upload failed. Please try again."); });
  }

  // Per-row upload from the cookie list — uploads both crops, then immediately
  // saves their URLs onto that cookie, no need to open the edit form.
  function handleRowImageUpload(cookieId, croppedFiles) {
    setUploadingCookieId(cookieId);
    uploadCroppedPhotos(croppedFiles)
      .then(d => {
        if (d.error) { setAdminMsg(d.error); setUploadingCookieId(null); return null; }
        return fetch(`${API}/admin/cookies/${cookieId}/image?token=${token}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_url: d.url, image_square_url: d.image_square_url }),
        }).then(r => r.json());
      })
      .then(d => {
        setUploadingCookieId(null);
        if (!d) return;
        if (d.error) { setAdminMsg(d.error); return; }
        setMenuCookies(prev => prev.map(c => c.id === cookieId ? { ...c, image: d.image, image_square: d.image_square } : c));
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
      image: cookie.image || "", image_square: cookie.image_square || "", instock: cookie.instock });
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

  function handleFavoriteImageUpload(croppedFiles) {
    setFavoriteImageUploading(true);
    uploadCroppedPhotos(croppedFiles)
      .then(d => {
        setFavoriteImageUploading(false);
        if (d.error) { setAdminMsg(d.error); return; }
        handleFavoriteField("image", d.url);
        handleFavoriteField("image_square", d.image_square_url);
      })
      .catch(() => { setFavoriteImageUploading(false); setAdminMsg("Upload failed. Please try again."); });
  }

  // Per-row upload from the fan favorites list — same pattern as cookie photos:
  // upload both crops, then immediately save their URLs onto that favorite.
  function handleRowFavoriteImageUpload(favoriteId, croppedFiles) {
    setUploadingFavoriteId(favoriteId);
    uploadCroppedPhotos(croppedFiles)
      .then(d => {
        if (d.error) { setAdminMsg(d.error); setUploadingFavoriteId(null); return null; }
        return fetch(`${API}/admin/fan-favorites/${favoriteId}/image?token=${token}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_url: d.url, image_square_url: d.image_square_url }),
        }).then(r => r.json());
      })
      .then(d => {
        setUploadingFavoriteId(null);
        if (!d) return;
        if (d.error) { setAdminMsg(d.error); return; }
        setFanFavorites(prev => prev.map(f => f.id === favoriteId ? { ...f, image: d.image, image_square: d.image_square } : f));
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
      image: favorite.image || "", image_square: favorite.image_square || "",
      sort_order: String(favorite.sort_order) });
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
        if (d.error) { setAdminMsg(d.error); return; }
        showToast("Fan favorite deleted");
        setDeleteConfirmFavorite(null);
        setFanFavorites(prev => prev.filter(f => f.id !== id));
      })
      .catch(() => {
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
        sort_order: parseInt(bundleForm.sort_order) || 0,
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
      sort_order: String(bundle.sort_order || 0),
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
        sort_order: parseInt(bundleForm.sort_order) || 0,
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
              <img src={cookieForm.image_square || cookieForm.image} alt="Preview"
                style={{ width: "56px", height: "56px", objectFit: "cover", borderRadius: "8px",
                  border: "1px solid rgba(201,150,58,0.3)" }} />
            )}
            <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0 }}>
              {imageUploading ? "Uploading..." : "Upload Photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                disabled={imageUploading}
                onChange={e => { openCropForFile(e.target.files[0], handleCookieImageUpload); e.target.value = ""; }} />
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
              <img src={favoriteForm.image_square || favoriteForm.image} alt="Preview"
                style={{ width: "56px", height: "56px", objectFit: "cover", borderRadius: "8px",
                  border: "1px solid rgba(201,150,58,0.3)" }} />
            )}
            <label className="admin-action-btn" style={{ cursor: "pointer", margin: 0 }}>
              {favoriteImageUploading ? "Uploading..." : "Upload Photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                disabled={favoriteImageUploading}
                onChange={e => { openCropForFile(e.target.files[0], handleFavoriteImageUpload); e.target.value = ""; }} />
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
        <div className="field-wrapper"><label>Bundle Order</label>
          <input type="number" placeholder="0" value={bundleForm.sort_order}
            onChange={e => handleBundleField("sort_order", e.target.value)} /></div>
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

  return (
    <div>
      <h1 style={{ margin: 0 }}>Menu</h1>

      {/* ── Cookie Flavor Management ────────────────────────────────────────── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px" }}>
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
                    <CookieImage src={cookie.image_square || cookie.image} name={cookie.name} width={100} height={100} />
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
                      onChange={e => {
                        openCropForFile(e.target.files[0], croppedFile => handleRowImageUpload(cookie.id, croppedFile));
                        e.target.value = "";
                      }} />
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
                    <CookieImage src={favorite.image_square || favorite.image} name={favorite.name} width={100} height={100} />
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
                      onChange={e => {
                        openCropForFile(e.target.files[0], croppedFile => handleRowFavoriteImageUpload(favorite.id, croppedFile));
                        e.target.value = "";
                      }} />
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
      <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "4px" }}>
        Shown on the Bundles page in Bundle Order (lowest first) within each section below.
      </p>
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
                        {" "}Order {bundle.sort_order || 0} ·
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

      {adminMsg && <p className="confirmation" style={{ marginTop: "20px" }}>{adminMsg}</p>}

      {cropState && (
        <ImageCropModal
          imageSrc={cropState.previewUrl}
          fileName={cropState.fileName}
          steps={CROP_STEPS}
          onCancel={closeCrop}
          onConfirm={handleCropConfirm}
        />
      )}
    </div>
  );
}

export default AdminMenu;
