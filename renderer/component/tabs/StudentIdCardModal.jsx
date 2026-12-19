"use client";
import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import jsPDF from "jspdf";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  IdCard,
  Download,
  Printer,
  Copy,
  Send,
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  Car,
  UserCheck,
  Clock,
  Calendar,
  Phone,
  Sparkles,
  AlertCircle,
  Camera,
  Trash2,
  User,
  Crop,
  ClipboardCheck,
  FlipHorizontal2,
} from "lucide-react";
import { fetchApi } from "@/lib/api";
import { readFileAsDataUrl } from "@/lib/studentPhoto";
import { StudentPhotoCropModal } from "./StudentPhotoCropModal";

function formatShortDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Generates a crisp 2x Retina (2160x1320) PNG Data URL of the Student Photo Identity Card
 * so both downloaded PNGs and printed PDFs render text and photos razor-sharp.
 */
async function renderStudentIdCardPngDataUrl(cardData, photoDataUrl) {
  const CARD_W = 1080;
  const CARD_H = 660;
  const CARD_SCALE = 2;

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(CARD_SCALE, CARD_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const { student, school, cardCode } = cardData;
  const schoolName = school?.school_name || "Driving School";
  const schoolPhone = school?.contact_Number || school?.contact_phone || "";
  const remaining = Number(student?.remaining_amount || 0);
  const feePaidLabel = remaining <= 0 ? "FEES PAID" : `DUE: ₹${remaining}`;

  // Background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Main Card Shell with soft shadow
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#ffffff";
  drawRoundedRect(ctx, 28, 24, 1024, 612, 28);
  ctx.fill();
  ctx.restore();

  // Clip card interior
  ctx.save();
  drawRoundedRect(ctx, 28, 24, 1024, 612, 28);
  ctx.clip();

  // Header Banner Gradient
  const grad = ctx.createLinearGradient(28, 24, 1052, 168);
  grad.addColorStop(0, "#1e222d");
  grad.addColorStop(0.65, "#2b3242");
  grad.addColorStop(1, "#c1552c");
  ctx.fillStyle = grad;
  ctx.fillRect(28, 24, 1024, 144);

  // School Brand Title
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 34px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(schoolName, 64, 86);

  ctx.fillStyle = "#f5d0bf";
  ctx.font = "600 18px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(
    schoolPhone
      ? `Official Student Identity Card  •  ${schoolPhone}`
      : "Official Student Identity Card",
    64,
    124
  );

  // Right Card ID Badge on Banner
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  drawRoundedRect(ctx, 815, 58, 200, 54, 14);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "center";
  ctx.fillText(cardCode, 915, 92);
  ctx.textAlign = "left";

  // Left Name & Header Block
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 36px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(String(student?.name || "Student").slice(0, 28), 64, 234);

  ctx.fillStyle = "#475569";
  ctx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(`Mobile: ${student?.mobile || "—"}`, 64, 270);

  // Status Pills
  const statusText = String(student?.Enrollment_status || "Active").toUpperCase();
  ctx.fillStyle = statusText === "ACTIVE" ? "#dcfce7" : "#dbeafe";
  drawRoundedRect(ctx, 64, 290, 134, 32, 8);
  ctx.fill();
  ctx.fillStyle = statusText === "ACTIVE" ? "#15803d" : "#1d4ed8";
  ctx.font = "bold 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(statusText, 131, 311);

  ctx.fillStyle = remaining <= 0 ? "#ecfdf5" : "#fef3c7";
  drawRoundedRect(ctx, 212, 290, 158, 32, 8);
  ctx.fill();
  ctx.fillStyle = remaining <= 0 ? "#047857" : "#b45309";
  ctx.fillText(feePaidLabel, 291, 311);
  ctx.textAlign = "left";

  // Info Grid Left Side
  const rows = [
    ["COURSE PACKAGE", student?.package_name || "Driving Course"],
    ["BATCH TIME SLOT", student?.batch_time || "As Scheduled"],
    ["INSTRUCTOR", student?.instructor?.name || "Assigned Trainer"],
    [
      "TRAINING VEHICLE",
      student?.car?.name
        ? `${student.car.name}${student.car.car_Number ? ` (${student.car.car_Number})` : ""}`
        : "School Vehicle",
    ],
    [
      "VALIDITY PERIOD",
      `${formatShortDate(student?.Course_Start_date)}  →  ${formatShortDate(student?.Course_End_Date)}`,
    ],
  ];

  const yStart = 362;
  rows.forEach(([label, val], idx) => {
    const colX = idx % 2 === 0 ? 64 : 390;
    const rowY = yStart + Math.floor(idx / 2) * 74;

    ctx.fillStyle = "#64748b";
    ctx.font = "bold 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(label, colX, rowY);

    ctx.fillStyle = "#0f172a";
    ctx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(String(val).slice(0, 28), colX, rowY + 28);
  });

  // Right Side: Student Photo Portrait Frame (replaces QR box)
  ctx.fillStyle = "#f8fafc";
  drawRoundedRect(ctx, 738, 198, 282, 348, 20);
  ctx.fill();
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 2;
  ctx.stroke();

  const photoX = 769;
  const photoY = 220;
  const photoSize = 220;

  let drawnPhoto = false;
  if (photoDataUrl) {
    try {
      const img = await loadImageElement(photoDataUrl);
      ctx.save();
      drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 16);
      ctx.clip();
      ctx.drawImage(img, photoX, photoY, photoSize, photoSize);
      ctx.restore();

      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 16);
      ctx.stroke();
      drawnPhoto = true;
    } catch {
      drawnPhoto = false;
    }
  }

  if (!drawnPhoto) {
    ctx.fillStyle = "#fff3ec";
    drawRoundedRect(ctx, photoX, photoY, photoSize, photoSize, 16);
    ctx.fill();
    ctx.strokeStyle = "#f3c7b5";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#c1552c";
    ctx.font = "bold 84px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      String(student?.name || "S").charAt(0).toUpperCase(),
      photoX + photoSize / 2,
      photoY + photoSize / 2 + 28
    );
    ctx.textAlign = "left";
  }

  ctx.fillStyle = "#334155";
  ctx.font = "bold 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("VERIFIED STUDENT PHOTO ID", 879, 476);

  ctx.fillStyle = "#c1552c";
  ctx.font = "bold 18px monospace";
  ctx.fillText(cardCode, 879, 506);
  ctx.textAlign = "left";

  // Footer Strip
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(28, 578, 1024, 58);
  ctx.fillStyle = "#475569";
  ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText("Present this Student ID Card before each practical driving lesson.", 64, 613);
  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  ctx.fillText("Verified by School Desk", 1016, 613);
  ctx.textAlign = "left";

  ctx.restore();
  return canvas.toDataURL("image/png");
}

function getAttendanceGridLayout(totalDays) {
  const count = Math.max(1, Math.min(45, Number(totalDays) || 21));
  let cols = 7;
  if (count <= 15) cols = 5;
  else if (count <= 21) cols = 7;
  else if (count <= 30) cols = 6;
  else cols = 9;
  const rows = Math.ceil(count / cols);
  return { count, cols, rows };
}

/**
 * Generates a crisp 2x Retina (2160x1320) PNG Data URL of the Back Side Attendance Card
 * with individual Day Boxes where instructors can mark daily attendance, date & signature.
 */
async function renderStudentIdCardBackPngDataUrl(
  cardData,
  { totalDays = 21, prefillAttendance = false } = {}
) {
  const CARD_W = 1080;
  const CARD_H = 660;
  const CARD_SCALE = 2;

  const canvas = document.createElement("canvas");
  canvas.width = CARD_W * CARD_SCALE;
  canvas.height = CARD_H * CARD_SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(CARD_SCALE, CARD_SCALE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const { student, school, cardCode, attendanceRecords = [] } = cardData;
  const schoolName = school?.school_name || "Driving School";

  // Background
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Card Shell
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#ffffff";
  drawRoundedRect(ctx, 28, 24, 1024, 612, 28);
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, 28, 24, 1024, 612, 28);
  ctx.clip();

  // Top Header Strip
  const grad = ctx.createLinearGradient(28, 24, 1052, 118);
  grad.addColorStop(0, "#1e222d");
  grad.addColorStop(0.7, "#2b3242");
  grad.addColorStop(1, "#c1552c");
  ctx.fillStyle = grad;
  ctx.fillRect(28, 24, 1024, 96);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(`${schoolName} — PRACTICAL TRAINING ATTENDANCE CARD`, 54, 66);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "600 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  const subMeta = [
    student?.name || "Student",
    cardCode,
    student?.batch_time || "Scheduled",
    `Trainer: ${student?.instructor?.name || "Assigned"}`,
  ].join("  •  ");
  ctx.fillText(subMeta, 54, 97, 812);

  // Right Total Days Pill
  const { count, cols, rows } = getAttendanceGridLayout(totalDays);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  drawRoundedRect(ctx, 886, 46, 138, 48, 12);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`DAYS 1 – ${count}`, 955, 76);
  ctx.textAlign = "left";

  // Day Boxes Grid: Clean open boxes numbered 1..N in soft light color for quick ✓ marking
  const gridX = 52;
  const gridY = 136;
  const gridW = 976;
  const gridH = 422;
  const gap = 12;
  const cellW = (gridW - gap * (cols - 1)) / cols;
  const cellH = (gridH - gap * (rows - 1)) / rows;
  const numFontSize = rows >= 5 ? 30 : rows >= 4 ? 36 : 42;

  for (let i = 0; i < count; i++) {
    const dayNumber = i + 1;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const bx = gridX + col * (cellW + gap);
    const by = gridY + row * (cellH + gap);

    const rec = prefillAttendance ? attendanceRecords[i] : null;
    const isPresent = rec?.status === "PRESENT";
    const isAbsent = rec?.status === "ABSENT";

    // Spacious clean day box
    ctx.fillStyle = isPresent ? "#ecfdf5" : isAbsent ? "#fff1f2" : "#f8fafc";
    drawRoundedRect(ctx, bx, by, cellW, cellH, 14);
    ctx.fill();
    ctx.strokeStyle = isPresent ? "#6ee7b7" : isAbsent ? "#fda4af" : "#cbd5e1";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Large light-colored day number (1..N) centered in the box so instructor pen ✓ stands out cleanly
    ctx.fillStyle = isPresent ? "#a7f3d0" : isAbsent ? "#fecdd3" : "#cbd5e1";
    ctx.font = `800 ${numFontSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(dayNumber), bx + cellW / 2, by + cellH / 2 + 2);

    if (isPresent || isAbsent) {
      ctx.fillStyle = isPresent ? "#059669" : "#e11d48";
      ctx.font = `bold ${Math.round(numFontSize * 0.65)}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
      ctx.fillText(isPresent ? "✓" : "✗", bx + cellW - 22, by + 22);
    }

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
  }

  // Footer Strip
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(28, 574, 1024, 62);

  ctx.fillStyle = "#334155";
  ctx.font = "bold 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText(`Instructor: Mark ✓ over Day 1 to ${count} box when student is present.`, 54, 610);

  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  ctx.fillText("Authorized School Stamp", 1024, 610);
  ctx.textAlign = "left";

  ctx.restore();
  return canvas.toDataURL("image/png");
}

async function copyImageDataUrlToClipboard(dataUrl) {
  if (typeof window !== "undefined" && window.ipc?.invoke) {
    try {
      const res = await window.ipc.invoke("copy-image-data-url", dataUrl);
      if (res?.success) return true;
    } catch {
      // Fallback to browser clipboard API
    }
  }

  if (typeof navigator !== "undefined" && navigator.clipboard && window.ClipboardItem) {
    const resp = await fetch(dataUrl);
    const blob = await resp.blob();
    await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
    return true;
  }

  return false;
}

export function StudentIdCardModal({ isOpen, onClose, student, onPhotoUpdated }) {
  const { t } = useTranslation();
  const [cardData, setCardData] = useState(null);
  const [photoDataUrl, setPhotoDataUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [caption, setCaption] = useState("");
  const [isSendingCloud, setIsSendingCloud] = useState(false);
  const [isSharingWeb, setIsSharingWeb] = useState(false);
  const [cloudNotice, setCloudNotice] = useState(null);
  const [cropSourceUrl, setCropSourceUrl] = useState(null);
  const [cardSide, setCardSide] = useState("front"); // "front" | "back"
  const [attendanceDays, setAttendanceDays] = useState(21);
  const [prefillAttendance, setPrefillAttendance] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !student?.id) return;
    let cancelled = false;
    setLoading(true);
    setCloudNotice(null);

    fetchApi(`/students/${student.id}/id-card`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json?.status && json?.data) {
          setCardData(json.data);
          setPhotoDataUrl(json.data.photoDataUrl || json.data.meta?.photoDataUrl || null);
          setCaption(json.data.shareText || "");
          setAttendanceDays(json.data.courseDays || json.data.student?.courseDays || 21);
        } else {
          toast.error(json?.message || "Failed to load Student Identity Card");
        }
      })
      .catch(() => {
        if (!cancelled) toast.error("Network error while loading Student Identity Card");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, student?.id]);

  const saveCroppedPhoto = async (processedDataUrl) => {
    if (!student?.id) return;
    setSavingPhoto(true);
    try {
      const res = await fetchApi(`/students/${student.id}/photo`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoDataUrl: processedDataUrl }),
      });
      const json = await res.json();
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to save student photo");
      }

      const savedUrl = json.data?.photoDataUrl || processedDataUrl;
      setPhotoDataUrl(savedUrl);
      setCropSourceUrl(null);
      onPhotoUpdated?.(savedUrl);
      toast.success("Student photo saved to Identity Card!");
    } catch (err) {
      toast.error(err?.message || "Failed to upload student photo");
    } finally {
      setSavingPhoto(false);
    }
  };

  const handlePhotoFileSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !student?.id) return;

    try {
      const rawUrl = await readFileAsDataUrl(file);
      setCropSourceUrl(rawUrl);
    } catch (err) {
      toast.error(err?.message || "Failed to open selected image");
    }
  };

  const handleRemovePhoto = async () => {
    if (!student?.id || !photoDataUrl) return;
    setSavingPhoto(true);
    try {
      const res = await fetchApi(`/students/${student.id}/photo`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoDataUrl: null }),
      });
      const json = await res.json();
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to remove student photo");
      }
      setPhotoDataUrl(null);
      onPhotoUpdated?.(null);
      toast.success("Student photo removed.");
    } catch (err) {
      toast.error(err?.message || "Failed to remove student photo");
    } finally {
      setSavingPhoto(false);
    }
  };

  const renderActiveSidePngDataUrl = async () => {
    if (!cardData) return null;
    if (cardSide === "back") {
      return renderStudentIdCardBackPngDataUrl(cardData, {
        totalDays: attendanceDays,
        prefillAttendance,
      });
    }
    return renderStudentIdCardPngDataUrl(cardData, photoDataUrl);
  };

  const handleDownloadPng = async () => {
    if (!cardData) return;
    try {
      const dataUrl = await renderActiveSidePngDataUrl();
      const link = document.createElement("a");
      const safeName = String(cardData.student?.name || "Student").replace(/[^a-z0-9]/gi, "_");
      const suffix = cardSide === "back" ? "Back-Attendance" : "Front-ID-Card";
      link.download = `${safeName}-${cardData.cardCode}-${suffix}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success(
        cardSide === "back"
          ? "Back Attendance Card PNG downloaded!"
          : "Front Identity Card PNG downloaded!"
      );
    } catch (err) {
      toast.error(err?.message || "Failed to download PNG");
    }
  };

  const handleCopyCardImage = async () => {
    if (!cardData) return;
    try {
      const dataUrl = await renderActiveSidePngDataUrl();
      const copied = await copyImageDataUrlToClipboard(dataUrl);
      if (copied) {
        toast.success(
          cardSide === "back"
            ? "Back Attendance Card image copied!"
            : "Front ID Card image copied!"
        );
      } else {
        toast.error("Clipboard image copy is not supported in this browser.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to copy ID Card image");
    }
  };

  const handleDownloadPdf = async () => {
    if (!cardData) return;
    try {
      const [frontDataUrl, backDataUrl] = await Promise.all([
        renderStudentIdCardPngDataUrl(cardData, photoDataUrl),
        renderStudentIdCardBackPngDataUrl(cardData, {
          totalDays: attendanceDays,
          prefillAttendance,
        }),
      ]);
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const schoolName = cardData.school?.school_name || "Driving School";

      // Page 1: Full-Size Front Photo ID + Back Attendance Sheet
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(30, 34, 45);
      doc.text(`${schoolName} — Student Identity & Attendance Card`, 14, 15);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Card ID: ${cardData.cardCode}   •   Course Duration: ${attendanceDays} Days   •   Generated: ${new Date().toLocaleDateString("en-IN")}`,
        14,
        21
      );

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text("FRONT SIDE (Photo Identity Card)", 14, 29);
      doc.addImage(frontDataUrl, "PNG", 14, 32, 182, 111, undefined, "NONE");

      // Dashed cut/fold divider
      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(14, 150, 196, 150);
      doc.setLineDashPattern([], 0);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`BACK SIDE (Training Attendance Card — Days 1 to ${attendanceDays} Check Boxes)`, 14, 157);
      doc.addImage(backDataUrl, "PNG", 14, 160, 182, 111, undefined, "NONE");

      // Page 2: Wallet-Size Duplex Cutout Pair (Front + Back stacked along fold line)
      doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(30, 34, 45);
      doc.text("Wallet-Size Two-Sided Cutout Copy (Cut outer border & fold on center dashed line)", 14, 20);

      doc.setDrawColor(148, 163, 184);
      doc.setLineDashPattern([2, 2], 0);
      doc.rect(14, 30, 108, 66);
      doc.rect(14, 96, 108, 66);
      doc.setLineDashPattern([], 0);

      doc.addImage(frontDataUrl, "PNG", 15, 31, 106, 64.8, undefined, "NONE");
      doc.addImage(backDataUrl, "PNG", 15, 97, 106, 64.8, undefined, "NONE");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text("Printing & Usage Guide:", 130, 38);
      const notes = doc.splitTextToSize(
        "• Page 1 gives full-size Front & Back cards for easy desk marking.\n• Page 2 gives a wallet-sized Front + Back cutout—cut the outer rectangle, fold along the center line, and laminate.\n• Boxes 1 to N use soft light numbers so instructors can simply tick (✓) each day present.",
        66
      );
      doc.text(notes, 130, 46);

      const safeName = String(cardData.student?.name || "Student").replace(/[^a-z0-9]/gi, "_");
      doc.save(`${safeName}-${cardData.cardCode}-ID-And-Attendance-Card.pdf`);
      toast.success("Printable Front + Back PDF ID Card downloaded!");
    } catch (err) {
      toast.error(err?.message || "Failed to generate PDF ID Card");
    }
  };

  const openWhatsAppExternal = (url) => {
    if (typeof window !== "undefined" && window.ipc?.send) {
      window.ipc.send("open-external-url", url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleShareWhatsAppWeb = async () => {
    if (!cardData) return;
    setIsSharingWeb(true);
    try {
      const dataUrl = await renderActiveSidePngDataUrl();
      const copied = await copyImageDataUrlToClipboard(dataUrl).catch(() => false);

      const res = await fetchApi(`/students/${student.id}/share-id-card-whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "whatsapp_web",
          customCaption: caption,
        }),
      });
      const json = await res.json();
      const targetUrl = json?.data?.whatsappUrl || cardData.whatsappUrl;

      openWhatsAppExternal(targetUrl);
      if (copied) {
        toast.success(
          "ID Card image copied to clipboard & WhatsApp opened! Press Paste (Cmd/Ctrl+V) in the chat to attach the photo ID card."
        );
      } else {
        toast.success("WhatsApp opened with Student ID Card details!");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to open WhatsApp share");
    } finally {
      setIsSharingWeb(false);
    }
  };

  const handleSendWhatsAppCloudApi = async () => {
    if (!cardData) return;
    setIsSendingCloud(true);
    setCloudNotice(null);
    try {
      const dataUrl = await renderActiveSidePngDataUrl();
      const res = await fetchApi(`/students/${student.id}/share-id-card-whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "cloud_api",
          imageBase64: dataUrl,
          customCaption: caption,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.status) {
        toast.error(json?.message || "Failed to send via WhatsApp API");
        return;
      }

      if (json.data?.sentViaCloudApi) {
        toast.success(json.message || "Student ID Card sent via WhatsApp Cloud API!");
        setCloudNotice({
          type: "success",
          text: `Delivered via WhatsApp Cloud API (Message ID: ${json.data.messageId || "Accepted"})`,
        });
      } else {
        setCloudNotice({
          type: "fallback",
          text:
            json.data?.fallbackReason ||
            json.message ||
            "WhatsApp Cloud API is not active. Click 'Share on WhatsApp (Web / App)' below!",
        });
        toast.info("Cloud API unavailable — use 'Share on WhatsApp (Web / App)' to send directly.");
      }
    } catch (err) {
      toast.error(err?.message || "Error sharing via WhatsApp API");
    } finally {
      setIsSendingCloud(false);
    }
  };

  const activeStudent = cardData?.student || student;
  const remainingDue = Number(activeStudent?.remaining_amount || 0);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] shadow-2xl">
        {/* Hidden Photo File Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handlePhotoFileSelected}
        />

        {/* Modal Header */}
        <DialogHeader className="p-5 pb-4 border-b border-gray-100 dark:border-[#2c3242] bg-gradient-to-r from-orange-50/80 via-amber-50/40 to-transparent dark:from-[#c1552c]/15 dark:to-transparent">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#c1552c] text-white flex items-center justify-center shadow-sm">
                <IdCard className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2">
                  <span>{t("Student Identity Card")}</span>
                  {cardData?.cardCode && (
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-900 text-white dark:bg-[#2c3242] dark:text-[#f2e9de]">
                      {cardData.cardCode}
                    </span>
                  )}
                </DialogTitle>
                <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-0.5">
                  Digital student photo ID card ready to download, print, or share directly on WhatsApp.
                </p>
              </div>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-5">
          {loading || !cardData ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-500">
              <div className="w-8 h-8 border-2 border-[#c1552c] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm font-medium">Loading Student Identity Card...</span>
            </div>
          ) : (
            <>
              {/* Front / Back Side Switcher & Attendance Options */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 dark:bg-[#171a22] p-2.5 rounded-xl border border-gray-200/80 dark:border-[#2c3242]">
                <div className="inline-flex rounded-lg bg-white dark:bg-[#1e222d] p-0.5 border border-gray-200 dark:border-[#323848]">
                  <button
                    type="button"
                    onClick={() => setCardSide("front")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      cardSide === "front"
                        ? "bg-[#c1552c] text-white shadow-xs"
                        : "text-gray-600 dark:text-[#a1a7b5] hover:text-gray-900 dark:hover:text-[#f2e9de]"
                    }`}
                  >
                    <IdCard className="w-3.5 h-3.5" />
                    <span>Front: Photo ID Card</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardSide("back")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      cardSide === "back"
                        ? "bg-[#c1552c] text-white shadow-xs"
                        : "text-gray-600 dark:text-[#a1a7b5] hover:text-gray-900 dark:hover:text-[#f2e9de]"
                    }`}
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Back: Attendance Boxes ({attendanceDays} Days)</span>
                  </button>
                </div>

                {cardSide === "back" ? (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="inline-flex items-center gap-1.5 text-gray-700 dark:text-[#c7ccd8] font-medium">
                      <span>Days:</span>
                      <select
                        value={attendanceDays}
                        onChange={(e) => setAttendanceDays(Number(e.target.value))}
                        className="rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] px-2 py-1 text-xs font-semibold"
                      >
                        {[15, 21, 30, 45].map((d) => (
                          <option key={d} value={d}>
                            {d} Days
                          </option>
                        ))}
                        {![15, 21, 30, 45].includes(cardData.courseDays || 21) && (
                          <option value={cardData.courseDays}>
                            {cardData.courseDays} Days (Course)
                          </option>
                        )}
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-gray-700 dark:text-[#c7ccd8] font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefillAttendance}
                        onChange={(e) => setPrefillAttendance(e.target.checked)}
                        className="rounded border-gray-300 text-[#c1552c] focus:ring-[#c1552c]"
                      />
                      <span>Pre-fill recorded P/A</span>
                    </label>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCardSide("back")}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c1552c] hover:underline cursor-pointer pr-1"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Flip to Back Attendance Sheet</span>
                  </button>
                )}
              </div>

              {cardSide === "front" ? (
              /* Visual Digital ID Card Preview (Front) */
              <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-[#323848] shadow-lg bg-white dark:bg-[#171a22]">
                {/* Card Top Gradient Banner */}
                <div className="px-5 py-4 bg-gradient-to-r from-[#1e222d] via-[#2b3242] to-[#c1552c] text-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-orange-300" />
                      <span className="text-xs font-semibold uppercase tracking-wider text-orange-200">
                        {cardData.school?.school_name || "Driving School"}
                      </span>
                    </div>
                    <h3 className="text-base font-bold mt-0.5">Official Student Identity Card</h3>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg bg-white/15 backdrop-blur-sm font-mono text-xs font-bold tracking-wider">
                    {cardData.cardCode}
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  {/* Left Details */}
                  <div className="md:col-span-8 space-y-4">
                    <div>
                      <h4 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] truncate capitalize">
                        {activeStudent?.name}
                      </h4>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <span className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-[#a1a7b5]">
                          <Phone className="w-3 h-3" />
                          {activeStudent?.mobile}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          {activeStudent?.Enrollment_status || "Active"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            remainingDue <= 0
                              ? "bg-teal-100 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                          }`}
                        >
                          {remainingDue <= 0 ? "Fees Paid" : `Due: ₹${remainingDue}`}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-[#1e222d] border border-gray-100 dark:border-[#2c3242]">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                          Course Package
                        </div>
                        <div className="text-xs font-bold text-gray-800 dark:text-[#f2e9de] mt-0.5 truncate">
                          {activeStudent?.package_name || "Driving Course"}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-[#1e222d] border border-gray-100 dark:border-[#2c3242]">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Batch Time
                        </div>
                        <div className="text-xs font-bold text-gray-800 dark:text-[#f2e9de] mt-0.5 truncate">
                          {activeStudent?.batch_time || "As Scheduled"}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-[#1e222d] border border-gray-100 dark:border-[#2c3242]">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1">
                          <UserCheck className="w-3 h-3" /> Instructor
                        </div>
                        <div className="text-xs font-bold text-gray-800 dark:text-[#f2e9de] mt-0.5 truncate">
                          {activeStudent?.instructor?.name || "Assigned Trainer"}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-[#1e222d] border border-gray-100 dark:border-[#2c3242]">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1">
                          <Car className="w-3 h-3" /> Training Vehicle
                        </div>
                        <div className="text-xs font-bold text-gray-800 dark:text-[#f2e9de] mt-0.5 truncate">
                          {activeStudent?.car?.name
                            ? `${activeStudent.car.name}${
                                activeStudent.car.car_Number ? ` (${activeStudent.car.car_Number})` : ""
                              }`
                            : "School Vehicle"}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-[#8a8d96] pt-1 border-t border-gray-100 dark:border-[#2c3242]">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#c1552c]" />
                        Valid:{" "}
                        <strong className="text-gray-800 dark:text-[#f2e9de]">
                          {formatShortDate(activeStudent?.Course_Start_date)}
                        </strong>{" "}
                        →{" "}
                        <strong className="text-gray-800 dark:text-[#f2e9de]">
                          {formatShortDate(activeStudent?.Course_End_Date)}
                        </strong>
                      </span>
                      <span>
                        Attendance:{" "}
                        <strong className="text-emerald-600">
                          {cardData.meta?.presentDays || 0} days
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Right Student Photo Box */}
                  <div className="md:col-span-4 flex flex-col items-center justify-center p-4 rounded-2xl bg-gray-50 dark:bg-[#1e222d] border border-gray-200/80 dark:border-[#2c3242]">
                    <div className="relative group w-40 h-40 rounded-2xl overflow-hidden border-2 border-white dark:border-[#323848] shadow-md bg-orange-50 dark:bg-[#171a22] flex items-center justify-center">
                      {photoDataUrl ? (
                        <img
                          src={photoDataUrl}
                          alt={activeStudent?.name || "Student Photo"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-center p-3 gap-1.5">
                          <div className="w-14 h-14 rounded-full bg-orange-100 dark:bg-[#c1552c]/20 text-[#c1552c] flex items-center justify-center">
                            <User className="w-7 h-7" />
                          </div>
                          <span className="text-[11px] font-medium text-gray-500 dark:text-[#8a8d96]">
                            No photo added
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={savingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-xs font-semibold gap-1 cursor-pointer"
                      >
                        <Camera className="w-5 h-5" />
                        <span>{photoDataUrl ? "Change Photo" : "Upload Photo"}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2.5">
                      <button
                        type="button"
                        disabled={savingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#171a22] border border-gray-200 dark:border-[#323848] hover:border-[#c1552c] text-[11px] font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer disabled:opacity-60"
                      >
                        <Camera className="w-3 h-3 text-[#c1552c]" />
                        <span>{savingPhoto ? "Saving..." : photoDataUrl ? "Change" : "Upload Photo"}</span>
                      </button>
                      {photoDataUrl && (
                        <>
                          <button
                            type="button"
                            disabled={savingPhoto}
                            onClick={() => setCropSourceUrl(photoDataUrl)}
                            title="Crop & Resize Photo"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#171a22] border border-gray-200 dark:border-[#323848] hover:border-[#c1552c] text-[11px] font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer disabled:opacity-60"
                          >
                            <Crop className="w-3 h-3 text-[#c1552c]" />
                            <span>Crop / Resize</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingPhoto}
                            onClick={handleRemovePhoto}
                            title="Remove Student Photo"
                            className="p-1.5 rounded-lg bg-white dark:bg-[#171a22] border border-gray-200 dark:border-[#323848] hover:text-red-600 text-gray-500 cursor-pointer disabled:opacity-60"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>

                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mt-2">
                      Verified Student Photo ID
                    </span>
                    <span className="text-xs font-mono font-bold text-[#c1552c] mt-0.5">
                      {cardData.cardCode}
                    </span>
                  </div>
                </div>
              </div>
              ) : (
              /* Visual Back Side: Instructor Daily Attendance Card */
              (() => {
                const { count, cols } = getAttendanceGridLayout(attendanceDays);
                const records = cardData.attendanceRecords || [];
                return (
                  <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-[#323848] shadow-lg bg-white dark:bg-[#171a22]">
                    <div className="px-5 py-3.5 bg-gradient-to-r from-[#1e222d] via-[#2b3242] to-[#c1552c] text-white flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-orange-200">
                          {cardData.school?.school_name || "Driving School"} — Attendance Log (Back Side)
                        </div>
                        <div className="text-xs text-slate-200 mt-0.5">
                          <strong>{activeStudent?.name}</strong> • {cardData.cardCode} •{" "}
                          {activeStudent?.batch_time || "Scheduled"} • Trainer:{" "}
                          {activeStudent?.instructor?.name || "Assigned"}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold">
                        Days 1 – {count}
                      </span>
                    </div>

                    <div className="p-4">
                      <div
                        className="grid gap-2.5"
                        style={{
                          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        }}
                      >
                        {Array.from({ length: count }, (_, idx) => {
                          const dayNumber = idx + 1;
                          const rec = prefillAttendance ? records[idx] : null;
                          const isPresent = rec?.status === "PRESENT";
                          const isAbsent = rec?.status === "ABSENT";

                          return (
                            <div
                              key={idx}
                              className={`relative rounded-xl border-2 flex items-center justify-center min-h-[76px] select-none transition-colors ${
                                isPresent
                                  ? "border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30"
                                  : isAbsent
                                  ? "border-rose-300 bg-rose-50 dark:bg-rose-950/30"
                                  : "border-slate-200 dark:border-[#323848] bg-slate-50/80 dark:bg-[#1e222d]"
                              }`}
                            >
                              <span
                                className={`text-2xl font-extrabold tracking-tight ${
                                  isPresent
                                    ? "text-emerald-300 dark:text-emerald-800"
                                    : isAbsent
                                    ? "text-rose-300 dark:text-rose-800"
                                    : "text-slate-300 dark:text-[#3a4154]"
                                }`}
                              >
                                {dayNumber}
                              </span>
                              {(isPresent || isAbsent) && (
                                <span
                                  className={`absolute top-1.5 right-2 text-sm font-black ${
                                    isPresent ? "text-emerald-600" : "text-rose-600"
                                  }`}
                                >
                                  {isPresent ? "✓" : "✗"}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-[#2c3242] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#a1a7b5]">
                        <span>
                          Instructor: Mark <strong>✓</strong> over Day 1 to {count} box when present
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-[#f2e9de]">
                          Authorized School Stamp
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()
              )}

              {/* Cloud API Delivery Notice */}
              {cloudNotice && (
                <div
                  className={`flex items-start gap-2.5 p-3 rounded-xl text-xs border ${
                    cloudNotice.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300"
                      : "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300"
                  }`}
                >
                  {cloudNotice.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{cloudNotice.text}</span>
                </div>
              )}

              {/* WhatsApp Caption Editor */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#c7ccd8] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-green-600" />
                    <span>WhatsApp Message / Image Caption</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setCaption(cardData.shareText || "")}
                    className="text-[11px] font-medium text-[#c1552c] hover:underline cursor-pointer"
                  >
                    Reset Default
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] p-3 text-xs text-gray-800 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
                />
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleShareWhatsAppWeb}
                  disabled={isSharingWeb}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {isSharingWeb ? "Opening WhatsApp..." : "Share on WhatsApp (Web / App)"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSendWhatsAppCloudApi}
                  disabled={isSendingCloud}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#c1552c] hover:bg-[#a94620] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {isSendingCloud ? "Sending Image..." : "Send Card via WhatsApp API"}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 dark:text-[#8a8d96]">
                  Tip: &ldquo;Share on WhatsApp&rdquo; automatically copies the Photo ID Card PNG so you can press Paste (`Cmd/Ctrl+V`) directly in WhatsApp!
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCardImage}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] hover:bg-gray-50 dark:hover:bg-[#252a38] text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] hover:bg-gray-50 dark:hover:bg-[#252a38] text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{cardSide === "back" ? "Back PNG" : "Front PNG"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] hover:bg-gray-50 dark:hover:bg-[#252a38] text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>PDF (Front + Back)</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </DialogContent>

      <StudentPhotoCropModal
        isOpen={Boolean(cropSourceUrl)}
        initialImageSrc={cropSourceUrl}
        isSaving={savingPhoto}
        onClose={() => setCropSourceUrl(null)}
        onApply={saveCroppedPhoto}
      />
    </Dialog>
  );
}
