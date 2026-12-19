"use client";
import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Crop,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Upload,
  Check,
  Move,
  Maximize2,
} from "lucide-react";
import {
  cropAndResizeStudentPhoto,
  loadPhotoImage,
  readFileAsDataUrl,
} from "@/lib/studentPhoto";

const RESOLUTION_OPTIONS = [
  { value: 512, label: "512 × 512 px (Compact)" },
  { value: 800, label: "800 × 800 px (High Print Clarity)" },
  { value: 1024, label: "1024 × 1024 px (Ultra HD)" },
];

const QUALITY_OPTIONS = [
  { id: "jpeg-high", label: "JPEG 95% (Sharp)", mimeType: "image/jpeg", quality: 0.95 },
  { id: "png-lossless", label: "PNG (Lossless)", mimeType: "image/png", quality: 1 },
  { id: "jpeg-compact", label: "JPEG 82% (Compact)", mimeType: "image/jpeg", quality: 0.82 },
];

export function StudentPhotoCropModal({
  isOpen,
  initialImageSrc,
  onClose,
  onApply,
  isSaving = false,
}) {
  const { t } = useTranslation();
  const [imageSrc, setImageSrc] = useState(initialImageSrc || "");
  const [loadedImg, setLoadedImg] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [outputSize, setOutputSize] = useState(800);
  const [qualityMode, setQualityMode] = useState("jpeg-high");
  const [applying, setApplying] = useState(false);

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragStateRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setImageSrc(initialImageSrc || "");
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotationDeg(0);
    }
  }, [isOpen, initialImageSrc]);

  useEffect(() => {
    if (!imageSrc) {
      setLoadedImg(null);
      return;
    }
    let cancelled = false;
    loadPhotoImage(imageSrc)
      .then((img) => {
        if (!cancelled) setLoadedImg(img);
      })
      .catch(() => {
        if (!cancelled) setLoadedImg(null);
      });
    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  // Draw live pixel-exact crop preview on the interactive canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImg) return;

    const previewPx = 280;
    const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    canvas.width = previewPx * dpr;
    canvas.height = previewPx * dpr;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, previewPx, previewPx);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const isRotatedOdd = Math.abs(Math.round(rotationDeg / 90)) % 2 === 1;
    const orientedW = isRotatedOdd ? loadedImg.height : loadedImg.width;
    const orientedH = isRotatedOdd ? loadedImg.width : loadedImg.height;

    const baseScale = previewPx / Math.min(orientedW, orientedH);
    const drawScale = baseScale * zoom;
    const scaledW = orientedW * drawScale;
    const scaledH = orientedH * drawScale;

    const maxShiftX = Math.max(0, (scaledW - previewPx) / 2);
    const maxShiftY = Math.max(0, (scaledH - previewPx) / 2);

    const tx = previewPx / 2 + offsetX * maxShiftX;
    const ty = previewPx / 2 + offsetY * maxShiftY;

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.scale(drawScale, drawScale);
    ctx.drawImage(loadedImg, -loadedImg.width / 2, -loadedImg.height / 2);
    ctx.restore();
  }, [loadedImg, zoom, offsetX, offsetY, rotationDeg]);

  const handlePointerDown = (e) => {
    if (!loadedImg) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initOffsetX: offsetX,
      initOffsetY: offsetY,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragStateRef.current || !loadedImg) return;
    const previewPx = 280;
    const isRotatedOdd = Math.abs(Math.round(rotationDeg / 90)) % 2 === 1;
    const orientedW = isRotatedOdd ? loadedImg.height : loadedImg.width;
    const orientedH = isRotatedOdd ? loadedImg.width : loadedImg.height;
    const baseScale = previewPx / Math.min(orientedW, orientedH);
    const drawScale = baseScale * zoom;

    const maxShiftX = Math.max(1, (orientedW * drawScale - previewPx) / 2);
    const maxShiftY = Math.max(1, (orientedH * drawScale - previewPx) / 2);

    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;

    const nextX = Math.max(-1, Math.min(1, dragStateRef.current.initOffsetX + dx / maxShiftX));
    const nextY = Math.max(-1, Math.min(1, dragStateRef.current.initOffsetY + dy / maxShiftY));

    setOffsetX(nextX);
    setOffsetY(nextY);
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handlePickDifferentFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const nextUrl = await readFileAsDataUrl(file);
      setImageSrc(nextUrl);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotationDeg(0);
    } catch (err) {
      toast.error(err?.message || "Could not load selected image");
    }
  };

  const handleReset = () => {
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setRotationDeg(0);
  };

  const handleConfirmCrop = async () => {
    if (!imageSrc) return;
    setApplying(true);
    try {
      const qOpt = QUALITY_OPTIONS.find((q) => q.id === qualityMode) || QUALITY_OPTIONS[0];
      const finalDataUrl = await cropAndResizeStudentPhoto({
        imageSrc,
        zoom,
        offsetX,
        offsetY,
        rotationDeg,
        outputSize,
        mimeType: qOpt.mimeType,
        quality: qOpt.quality,
      });
      await onApply?.(finalDataUrl);
    } catch (err) {
      toast.error(err?.message || "Failed to process cropped photo");
    } finally {
      setApplying(false);
    }
  };

  const busy = applying || isSaving;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl p-0 rounded-2xl bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] shadow-2xl overflow-hidden">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handlePickDifferentFile}
        />

        <DialogHeader className="p-5 pb-4 border-b border-gray-100 dark:border-[#2c3242] bg-gradient-to-r from-orange-50/80 to-transparent dark:from-[#c1552c]/15">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#c1552c] text-white flex items-center justify-center shadow-sm">
                <Crop className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-gray-900 dark:text-[#f2e9de]">
                  {t("Crop & Resize Student Photo")}
                </DialogTitle>
                <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-0.5">
                  Drag to position face, zoom, rotate, and pick output clarity for crisp PDF/ID Card printing.
                </p>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-5">
          {/* Interactive Crop Frame */}
          <div className="flex flex-col items-center gap-3">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative w-[280px] h-[280px] rounded-2xl overflow-hidden border-2 border-[#c1552c] shadow-lg bg-slate-100 dark:bg-[#171a22] cursor-grab active:cursor-grabbing select-none touch-none"
            >
              <canvas ref={canvasRef} className="w-full h-full block" />
              {/* Subtle rule-of-thirds crop guide */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-white/25" />
                <div className="border-r border-white/25" />
                <div />
              </div>
              <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/55 text-white text-[10px] font-medium inline-flex items-center gap-1 whitespace-nowrap">
                <Move className="w-3 h-3" />
                <span>Drag to reposition</span>
              </div>
            </div>

            {loadedImg && (
              <div className="text-[11px] text-gray-500 dark:text-[#8a8d96]">
                Original: {loadedImg.width} × {loadedImg.height} px  •  Zoom: {zoom.toFixed(2)}×
              </div>
            )}
          </div>

          {/* Zoom & Rotate Controls */}
          <div className="space-y-3 bg-gray-50 dark:bg-[#171a22] p-3.5 rounded-xl border border-gray-200/80 dark:border-[#2c3242]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] hover:bg-gray-100 text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min="1"
                max="3"
                step="0.02"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-[#c1552c] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] hover:bg-gray-100 text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] hover:bg-gray-100 text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#c1552c]" />
                  <span>Rotate 90°</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] hover:bg-gray-100 text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] hover:border-[#c1552c] text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#c1552c]" />
                <span>Choose File</span>
              </button>
            </div>
          </div>

          {/* Resize & Quality Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] flex items-center gap-1 mb-1">
                <Maximize2 className="w-3 h-3 text-[#c1552c]" />
                <span>Resize Output</span>
              </label>
              <select
                value={outputSize}
                onChange={(e) => setOutputSize(Number(e.target.value))}
                className="w-full rounded-xl border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] px-3 py-2 text-xs font-semibold text-gray-800 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
              >
                {RESOLUTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] block mb-1">
                Clarity / Format
              </label>
              <select
                value={qualityMode}
                onChange={(e) => setQualityMode(e.target.value)}
                className="w-full rounded-xl border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] px-3 py-2 text-xs font-semibold text-gray-800 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
              >
                {QUALITY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100 dark:border-[#2c3242]">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-gray-200 dark:border-[#323848] text-xs font-semibold text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#252a38] cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !loadedImg}
              onClick={handleConfirmCrop}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#c1552c] hover:bg-[#a94620] text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              <span>{busy ? "Saving Photo..." : "Apply & Save Photo"}</span>
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
