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
  IdCard,
  Search,
  CheckCircle2,
  ShieldCheck,
  Car,
  UserCheck,
  Clock,
  Phone,
  AlertCircle,
} from "lucide-react";
import { fetchApi } from "@/lib/api";

export function StudentQrVerifyModal({
  isOpen,
  onClose,
  defaultMarkAttendance = false,
  onVerified,
}) {
  const { t } = useTranslation();
  const [scanInput, setScanInput] = useState("");
  const [markAttendance, setMarkAttendance] = useState(defaultMarkAttendance);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  const inputRef = useRef(null);

  useEffect(() => {
    setMarkAttendance(defaultMarkAttendance);
  }, [defaultMarkAttendance]);

  useEffect(() => {
    if (!isOpen) {
      setResult(null);
      setErrorMsg("");
      setScanInput("");
      return;
    }
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
    return () => {
      clearTimeout(timer);
    };
  }, [isOpen]);

  const handleVerifyCode = async (rawCode, autoMark = markAttendance) => {
    const code = String(rawCode ?? scanInput).trim();
    if (!code) {
      toast.error("Enter a Student Card ID (e.g. SD-XXXXXXXX), mobile, or name.");
      return;
    }

    setVerifying(true);
    setErrorMsg("");
    try {
      const res = await fetchApi("/students/verify-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          markAttendance: autoMark,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.status) {
        setResult(null);
        setErrorMsg(json?.message || "Student ID Card not found");
        toast.error(json?.message || "Student ID Card not found");
        return;
      }

      setResult(json.data);
      toast.success(json.message || `Verified ${json.data?.student?.name}`);
      onVerified?.(json.data);
    } catch {
      setErrorMsg("Network error while verifying Student ID Card");
      toast.error("Network error while verifying Student ID Card");
    } finally {
      setVerifying(false);
    }
  };

  const student = result?.student;
  const remainingDue = Number(student?.remaining_amount || 0);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg p-0 rounded-2xl bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] shadow-2xl overflow-hidden">
        <DialogHeader className="p-5 pb-4 border-b border-gray-100 dark:border-[#2c3242] bg-gradient-to-r from-orange-50/80 to-transparent dark:from-[#c1552c]/15">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#c1552c] text-white flex items-center justify-center shadow-sm">
              <IdCard className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-gray-900 dark:text-[#f2e9de]">
                {t("Verify Student ID Card & Check-In")}
              </DialogTitle>
              <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-0.5">
                Look up by Card ID (e.g. SD-XXXXXXXX), mobile number, or student name.
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleVerifyCode(scanInput, markAttendance);
            }}
            className="space-y-3"
          >
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={inputRef}
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Enter SD-XXXXXXXX, mobile number, or student name..."
                  className="w-full rounded-xl border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] pl-9 pr-3.5 py-2.5 text-sm text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
                />
              </div>
              <button
                type="submit"
                disabled={verifying}
                className="px-4 py-2.5 rounded-xl bg-[#c1552c] hover:bg-[#a94620] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {verifying ? "..." : "Lookup"}
              </button>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-[#c7ccd8] cursor-pointer">
              <input
                type="checkbox"
                checked={markAttendance}
                onChange={(e) => setMarkAttendance(e.target.checked)}
                className="rounded border-gray-300 text-[#c1552c] focus:ring-[#c1552c]"
              />
              <span>Auto-mark Today&apos;s Attendance Present on verification</span>
            </label>
          </form>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && student && (
            <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {student.photoDataUrl ? (
                    <img
                      src={student.photoDataUrl}
                      alt={student.name}
                      className="w-11 h-11 rounded-xl object-cover border border-emerald-300 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-sm text-gray-900 dark:text-[#f2e9de]">
                        {student.name}
                      </h4>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                        {result.cardCode}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-[#a1a7b5] flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" /> {student.mobile}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded-lg bg-white dark:bg-[#171a22] border border-gray-100 dark:border-[#2c3242]">
                  <span className="text-[10px] text-gray-400 uppercase block">Batch Slot</span>
                  <span className="font-semibold text-gray-800 dark:text-[#f2e9de] flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-[#c1552c]" />
                    {student.batch_time || "Scheduled"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#171a22] border border-gray-100 dark:border-[#2c3242]">
                  <span className="text-[10px] text-gray-400 uppercase block">Vehicle & Trainer</span>
                  <span className="font-semibold text-gray-800 dark:text-[#f2e9de] flex items-center gap-1 mt-0.5 truncate">
                    <Car className="w-3 h-3 text-[#c1552c]" />
                    {student.car?.name || "Vehicle"} • {student.instructor?.name || "Trainer"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#171a22] border border-gray-100 dark:border-[#2c3242]">
                  <span className="text-[10px] text-gray-400 uppercase block">Fee Status</span>
                  <span
                    className={`font-bold mt-0.5 block ${
                      remainingDue <= 0 ? "text-emerald-600" : "text-amber-600"
                    }`}
                  >
                    {remainingDue <= 0 ? "Paid in Full" : `Due ₹${remainingDue}`}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#171a22] border border-gray-100 dark:border-[#2c3242]">
                  <span className="text-[10px] text-gray-400 uppercase block">Today Attendance</span>
                  <span className="font-bold text-gray-800 dark:text-[#f2e9de] mt-0.5 block">
                    {result.todayAttendance?.status || "NOT MARKED"}
                  </span>
                </div>
              </div>

              {result.todayAttendance?.status !== "PRESENT" && (
                <button
                  type="button"
                  onClick={() => handleVerifyCode(result.cardCode, true)}
                  className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Mark Present for Today</span>
                </button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
