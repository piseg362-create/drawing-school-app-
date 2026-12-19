"use client";
import React, { useEffect, useState } from "react";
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
  Award,
  Download,
  Printer,
  Copy,
  ExternalLink,
  Check,
  Sparkles,
  Image as ImageIcon,
} from "lucide-react";
import {
  CERTIFICATE_TEMPLATES,
  renderCertificateCanvasDataUrl,
} from "@/lib/certificateTemplates";

const CERTIFICATE_TITLES = [
  "CERTIFICATE OF COMPLETION",
  "CERTIFICATE OF DRIVING EXCELLENCE",
  "PRACTICAL TRAINING CERTIFICATE",
  "CERTIFICATE OF ACHIEVEMENT",
];

async function copyImageDataUrlToClipboard(dataUrl) {
  if (typeof window !== "undefined" && window.ipc?.invoke) {
    try {
      const res = await window.ipc.invoke("copy-image-data-url", dataUrl);
      if (res?.success) return true;
    } catch {
      // Fallback to browser clipboard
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

export function StudentCertificateModal({
  isOpen,
  onClose,
  student,
  schoolInfo,
  skills,
  milestones,
  attendanceSummary,
  trainerRemarks,
  photoDataUrl,
  onIssued,
}) {
  const { t } = useTranslation();
  const [selectedTemplateId, setSelectedTemplateId] = useState(CERTIFICATE_TEMPLATES[0].id);
  const [certificateTitle, setCertificateTitle] = useState(CERTIFICATE_TITLES[0]);
  const [customRemarks, setCustomRemarks] = useState(trainerRemarks || "");
  const [includePhoto, setIncludePhoto] = useState(Boolean(photoDataUrl));
  const [previewDataUrl, setPreviewDataUrl] = useState("");
  const [rendering, setRendering] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCustomRemarks(trainerRemarks || "");
      setIncludePhoto(Boolean(photoDataUrl));
    }
  }, [isOpen, trainerRemarks, photoDataUrl]);

  useEffect(() => {
    if (!isOpen || !student?.id) return;
    let cancelled = false;
    setRendering(true);

    renderCertificateCanvasDataUrl({
      templateId: selectedTemplateId,
      student,
      schoolInfo,
      skills,
      milestones,
      attendanceSummary,
      trainerRemarks: customRemarks,
      photoDataUrl,
      includePhoto,
      certificateTitle,
    })
      .then((url) => {
        if (!cancelled) setPreviewDataUrl(url);
      })
      .catch((err) => {
        console.error("Failed rendering certificate preview:", err);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    selectedTemplateId,
    student,
    schoolInfo,
    skills,
    milestones,
    attendanceSummary,
    customRemarks,
    photoDataUrl,
    includePhoto,
    certificateTitle,
  ]);

  const getFreshDataUrl = async () => {
    return renderCertificateCanvasDataUrl({
      templateId: selectedTemplateId,
      student,
      schoolInfo,
      skills,
      milestones,
      attendanceSummary,
      trainerRemarks: customRemarks,
      photoDataUrl,
      includePhoto,
      certificateTitle,
    });
  };

  const handleDownloadPdf = async () => {
    if (!student || busyAction) return;
    setBusyAction(true);
    try {
      const dataUrl = await getFreshDataUrl();
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      doc.addImage(dataUrl, "PNG", 0, 0, 297, 210, undefined, "NONE");
      const safeName = String(student.name || "student")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      doc.save(`certificate-${safeName}-${selectedTemplateId}.pdf`);
      toast.success("Certificate PDF downloaded!");
      await onIssued?.(new Date().toISOString());
    } catch (err) {
      toast.error(err?.message || "Failed to generate certificate PDF");
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!student || busyAction) return;
    setBusyAction(true);
    try {
      const dataUrl = await getFreshDataUrl();
      const link = document.createElement("a");
      const safeName = String(student.name || "student")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
      link.download = `certificate-${safeName}-${selectedTemplateId}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Certificate PNG downloaded!");
      await onIssued?.(new Date().toISOString());
    } catch (err) {
      toast.error(err?.message || "Failed to download certificate PNG");
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopyImage = async () => {
    if (!student || busyAction) return;
    setBusyAction(true);
    try {
      const dataUrl = await getFreshDataUrl();
      const ok = await copyImageDataUrlToClipboard(dataUrl);
      if (ok) {
        toast.success("Certificate image copied to clipboard!");
      } else {
        toast.error("Clipboard image copy is not supported here.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to copy certificate image");
    } finally {
      setBusyAction(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!student || busyAction) return;
    setBusyAction(true);
    try {
      const dataUrl = await getFreshDataUrl();
      const copied = await copyImageDataUrlToClipboard(dataUrl).catch(() => false);

      const schoolName = schoolInfo?.school_name || "Driving School";
      const cleanMobile = String(student.mobile || "").replace(/\D/g, "");
      const phone = cleanMobile.length === 10 ? `91${cleanMobile}` : cleanMobile;
      const msg = `🎓 *Congratulations ${student.name}!* \n\nYour *${certificateTitle}* from *${schoolName}* for the *${
        student.package_name || "Driving"
      }* course is ready.\n\nDrive safely and all the best! 🚗`;
      const url = phone
        ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`
        : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;

      if (typeof window !== "undefined" && window.ipc?.send) {
        window.ipc.send("open-external-url", url);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }

      if (copied) {
        toast.success(
          "Certificate image copied & WhatsApp opened! Press Paste (Cmd/Ctrl+V) in chat to attach the certificate."
        );
      } else {
        toast.success("WhatsApp opened with congratulatory message!");
      }
      await onIssued?.(new Date().toISOString());
    } catch (err) {
      toast.error(err?.message || "Failed to share certificate on WhatsApp");
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] overflow-y-auto p-0 rounded-2xl bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] shadow-2xl">
        <DialogHeader className="p-5 pb-4 border-b border-gray-100 dark:border-[#2c3242] bg-gradient-to-r from-orange-50/80 via-amber-50/40 to-transparent dark:from-[#c1552c]/15 dark:to-transparent">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#c1552c] text-white flex items-center justify-center shadow-sm">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-gray-900 dark:text-[#f2e9de]">
                {t("Choose Certificate Template")} (5 Designs)
              </DialogTitle>
              <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-0.5">
                Pick one of the 5 professional certificate styles, customize title/photo, and export crisp PDF or PNG.
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-5">
          {/* 5 Template Selector Cards */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-2.5 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#c1552c]" />
              <span>Select Certificate Design (1 – 5)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              {CERTIFICATE_TEMPLATES.map((tpl, idx) => {
                const isSelected = tpl.id === selectedTemplateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`relative text-left p-3 rounded-xl border-2 transition-all cursor-pointer ${
                      isSelected
                        ? "border-[#c1552c] bg-orange-50/60 dark:bg-[#c1552c]/15 shadow-sm"
                        : "border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] hover:border-gray-300 dark:hover:border-[#475068]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-2">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#252a38] text-slate-600 dark:text-[#a1a7b5]">
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        {tpl.swatches.map((hex, sIdx) => (
                          <span
                            key={sIdx}
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="text-xs font-bold text-gray-900 dark:text-[#f2e9de] leading-snug">
                      {tpl.name}
                    </div>
                    <div className="text-[10px] text-gray-500 dark:text-[#8a8d96] mt-0.5 line-clamp-2">
                      {tpl.tagline}
                    </div>
                    {isSelected && (
                      <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#c1552c] text-white flex items-center justify-center shadow-sm">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Customization Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-gray-50 dark:bg-[#171a22] p-3.5 rounded-xl border border-gray-200/80 dark:border-[#2c3242] items-end">
            <div className="sm:col-span-4">
              <label className="text-[11px] font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                Certificate Heading
              </label>
              <select
                value={certificateTitle}
                onChange={(e) => setCertificateTitle(e.target.value)}
                className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] px-2.5 py-1.5 text-xs font-semibold text-gray-800 dark:text-[#f2e9de]"
              >
                {CERTIFICATE_TITLES.map((title) => (
                  <option key={title} value={title}>
                    {title}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="text-[11px] font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                Trainer Remarks (Optional)
              </label>
              <input
                type="text"
                value={customRemarks}
                onChange={(e) => setCustomRemarks(e.target.value)}
                placeholder="e.g. Confident in city traffic & parking"
                className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#1e222d] px-2.5 py-1.5 text-xs text-gray-800 dark:text-[#f2e9de]"
              />
            </div>

            <div className="sm:col-span-3 flex items-center pb-1">
              <label
                className={`inline-flex items-center gap-2 text-xs font-semibold ${
                  photoDataUrl
                    ? "text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                    : "text-gray-400 cursor-not-allowed"
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!photoDataUrl}
                  checked={includePhoto}
                  onChange={(e) => setIncludePhoto(e.target.checked)}
                  className="rounded border-gray-300 text-[#c1552c] focus:ring-[#c1552c]"
                />
                <span>{photoDataUrl ? "Include Student Photo" : "No Photo Uploaded"}</span>
              </label>
            </div>
          </div>

          {/* Live High-Res Certificate Preview */}
          <div className="rounded-2xl overflow-hidden border border-gray-200 dark:border-[#323848] bg-slate-100 dark:bg-[#11131a] p-3 flex items-center justify-center min-h-[260px] relative">
            {previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt="Certificate Preview"
                className="w-full max-h-[420px] object-contain rounded-lg shadow-md"
              />
            ) : (
              <div className="text-xs text-gray-500">Generating certificate preview...</div>
            )}
            {rendering && (
              <div className="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-black/60 text-white text-[10px] font-semibold">
                Updating preview...
              </div>
            )}
          </div>

          {/* Export & Share Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-[#2c3242]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={handleShareWhatsApp}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Share on WhatsApp</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleCopyImage}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] hover:bg-gray-50 text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer disabled:opacity-60"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Image</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 dark:border-[#323848] bg-white dark:bg-[#171a22] hover:bg-gray-50 text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer disabled:opacity-60"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#c1552c]" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#c1552c] hover:bg-[#a94620] text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Printer className="w-4 h-4" />
                <span>{busyAction ? "Generating..." : "Download PDF Certificate"}</span>
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
