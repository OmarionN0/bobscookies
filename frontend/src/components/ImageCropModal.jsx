// ImageCropModal — lets an admin drag/zoom to choose exactly which part of
// an uploaded photo gets used, instead of leaving it to an automatic
// crop/pad. Shown right after a file is picked, before anything is sent to
// /admin/upload-image — the backend only ever receives the already-cropped
// result(s).
//
// Takes a list of `steps` (each { key, aspect, label }) and walks the admin
// through one crop per step against the SAME source photo — e.g. a 4:3 crop
// for the Menu card, then a square crop for the admin thumbnail / Bundles
// picker — so one upload produces a properly-framed photo for every box
// shape it's shown in, not just one. onConfirm receives { [key]: File }.

import { useState, useCallback } from "react";
import Cropper from "react-easy-crop";
import { getCroppedImageFile } from "../utils/cropImage";

// Below 1, the photo is smaller than the crop frame, so the leftover frame
// space shows the stage's solid background instead of being empty/transparent.
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function ImageCropModal({ imageSrc, fileName, steps, onCancel, onConfirm }) {
  const [stepIndex, setStepIndex]     = useState(0);
  const [results, setResults]         = useState({});
  const [crop, setCrop]               = useState({ x: 0, y: 0 });
  const [zoom, setZoom]               = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [saving, setSaving]           = useState(false);

  const step = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;

  const handleCropComplete = useCallback((_croppedArea, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  async function handleConfirmStep() {
    if (!croppedAreaPixels) return;
    setSaving(true);
    try {
      const file = await getCroppedImageFile(imageSrc, croppedAreaPixels, fileName);
      const nextResults = { ...results, [step.key]: file };
      if (isLastStep) {
        onConfirm(nextResults);
        return;
      }
      setResults(nextResults);
      setStepIndex(i => i + 1);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="modal-backdrop" onClick={saving ? undefined : onCancel} />
      <div className="crop-modal">
        <h3 style={{ color: "var(--gold-light)", margin: 0 }}>
          Crop Photo{steps.length > 1 ? ` — Step ${stepIndex + 1} of ${steps.length}` : ""}
        </h3>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", margin: "4px 0 16px" }}>
          {step.label ? `${step.label}. ` : ""}
          Drag to reposition, scroll or pinch to zoom. The highlighted area is what customers will see.
        </p>

        <div className="crop-modal-stage">
          <Cropper
            // Remounts react-easy-crop fresh for each step — without this,
            // changing `aspect` on an already-mounted Cropper can leave its
            // internal crop-size calculations briefly out of sync with the
            // new aspect, so the cropped pixels handed to the previous
            // step's confirm could reflect the step BEING switched to
            // rather than the one just confirmed.
            key={step.key}
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            restrictPosition={false}
            aspect={step.aspect}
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
          <button type="button" className="admin-action-btn" onClick={handleConfirmStep} disabled={saving || !croppedAreaPixels}>
            {saving ? "Saving..." : isLastStep ? "Use This Crop" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ImageCropModal;
