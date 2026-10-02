// ImageCropModal — lets an admin drag/zoom to choose exactly which part of
// an uploaded photo gets used, instead of leaving it to an automatic
// crop/pad. Shown right after a file is picked, before it's sent to
// /admin/upload-image — the backend only ever receives the already-cropped
// result.

import { useState, useCallback } from "react";
import Cropper from "react-easy-crop";
import { getCroppedImageFile } from "../utils/cropImage";

// Below 1, the photo is smaller than the crop frame, so the leftover frame
// space shows the stage's solid background instead of being empty/transparent.
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function ImageCropModal({ imageSrc, fileName, aspect = 4 / 3, onCancel, onConfirm }) {
  const [crop, setCrop]               = useState({ x: 0, y: 0 });
  const [zoom, setZoom]               = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [saving, setSaving]           = useState(false);

  const handleCropComplete = useCallback((_croppedArea, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  async function handleConfirm() {
    if (!croppedAreaPixels) return;
    setSaving(true);
    try {
      const file = await getCroppedImageFile(imageSrc, croppedAreaPixels, fileName);
      onConfirm(file);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="modal-backdrop" onClick={saving ? undefined : onCancel} />
      <div className="crop-modal">
        <h3 style={{ color: "var(--gold-light)", margin: 0 }}>Crop Photo</h3>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", margin: "4px 0 16px" }}>
          Drag to reposition, scroll or pinch to zoom. The highlighted area is what customers will see.
        </p>

        <div className="crop-modal-stage">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            restrictPosition={false}
            aspect={aspect}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={handleCropComplete}
          />
        </div>

        <div className="crop-modal-zoom">
          <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>Zoom</span>
          <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step="0.01" value={zoom}
            onChange={e => setZoom(Number(e.target.value))} />
        </div>

        <div className="crop-modal-actions">
          <button type="button" className="admin-action-btn"
            style={{ background: "transparent", color: "var(--muted)", borderColor: "rgba(201,150,58,0.2)" }}
            onClick={onCancel} disabled={saving}>
            Cancel
          </button>
          <button type="button" className="admin-action-btn" onClick={handleConfirm} disabled={saving || !croppedAreaPixels}>
            {saving ? "Saving..." : "Use This Crop"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ImageCropModal;
