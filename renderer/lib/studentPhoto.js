/**
 * Utilities for reading, cropping, rotating, and resizing student portrait photos
 * at high clarity for Student Identity Cards, PNG downloads, PDFs, and WhatsApp sharing.
 */

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("Please select an image file."));
      return;
    }
    if (file.type && !file.type.startsWith("image/")) {
      reject(new Error("Please choose a valid image file (JPG, PNG, or WEBP)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

export function loadPhotoImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Selected file could not be loaded as an image."));
    img.src = src;
  });
}

/**
 * Crops, pans, zooms, rotates, and resizes an image source into a crisp square portrait Data URL.
 * offsetX / offsetY are normalized (-1 to +1) fractions of the extra scrollable image range.
 */
export async function cropAndResizeStudentPhoto({
  imageSrc,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
  rotationDeg = 0,
  outputSize = 800,
  mimeType = "image/jpeg",
  quality = 0.94,
}) {
  const img = await loadPhotoImage(imageSrc);
  const safeZoom = Math.max(1, Math.min(4, Number(zoom) || 1));
  const safeSize = Math.max(256, Math.min(1200, Number(outputSize) || 800));
  const rotRad = (((Number(rotationDeg) || 0) % 360) * Math.PI) / 180;
  const isRotatedOdd = Math.abs(Math.round((Number(rotationDeg) || 0) / 90)) % 2 === 1;

  const orientedW = isRotatedOdd ? img.height : img.width;
  const orientedH = isRotatedOdd ? img.width : img.height;

  // Compute cover-fit scale so at zoom = 1 the shortest side fills safeSize completely
  const baseScale = safeSize / Math.min(orientedW, orientedH);
  const drawScale = baseScale * safeZoom;

  const scaledW = orientedW * drawScale;
  const scaledH = orientedH * drawScale;

  const maxShiftX = Math.max(0, (scaledW - safeSize) / 2);
  const maxShiftY = Math.max(0, (scaledH - safeSize) / 2);

  const clampedOffsetX = Math.max(-1, Math.min(1, Number(offsetX) || 0));
  const clampedOffsetY = Math.max(-1, Math.min(1, Number(offsetY) || 0));

  const tx = safeSize / 2 + clampedOffsetX * maxShiftX;
  const ty = safeSize / 2 + clampedOffsetY * maxShiftY;

  const canvas = document.createElement("canvas");
  canvas.width = safeSize;
  canvas.height = safeSize;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, safeSize, safeSize);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(rotRad);
  ctx.scale(drawScale, drawScale);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();

  if (mimeType === "image/png") {
    return canvas.toDataURL("image/png");
  }
  return canvas.toDataURL("image/jpeg", Math.max(0.6, Math.min(1, Number(quality) || 0.94)));
}

/**
 * Convenience helper for zero-UI default center-crop high-resolution resize.
 */
export async function resizeStudentPhotoFile(file, targetSize = 800, quality = 0.94) {
  const imageSrc = await readFileAsDataUrl(file);
  return cropAndResizeStudentPhoto({
    imageSrc,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
    outputSize: targetSize,
    mimeType: "image/jpeg",
    quality,
  });
}
