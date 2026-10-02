// cropImage — takes the pixel crop rectangle react-easy-crop reports and
// renders just that rectangle onto a canvas, producing the final cropped
// photo as a File ready to hand to the existing /admin/upload-image flow.
// Runs entirely client-side; the backend never sees the uncropped original.

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img));
    img.addEventListener("error", reject);
    img.crossOrigin = "anonymous";
    img.src = src;
  });
}

export async function getCroppedImageFile(imageSrc, croppedAreaPixels, fileName, mimeType = "image/jpeg") {
  const image = await loadImage(imageSrc);
  const canvas = document.createElement("canvas");
  canvas.width = croppedAreaPixels.width;
  canvas.height = croppedAreaPixels.height;
  const ctx = canvas.getContext("2d");

  // Zooming out past 1x leaves part of the crop frame outside the photo
  // (see ImageCropModal's minZoom) — fill that leftover space with the
  // site's card background (matches --surface) instead of leaving it to
  // whatever color the JPEG encoder defaults an untouched canvas to.
  ctx.fillStyle = "#2a1c0e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.drawImage(
    image,
    croppedAreaPixels.x, croppedAreaPixels.y, croppedAreaPixels.width, croppedAreaPixels.height,
    0, 0, croppedAreaPixels.width, croppedAreaPixels.height
  );

  const blob = await new Promise(resolve => canvas.toBlob(resolve, mimeType, 0.92));
  return new File([blob], fileName, { type: mimeType });
}
