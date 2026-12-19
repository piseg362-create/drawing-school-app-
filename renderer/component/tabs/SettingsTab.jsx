import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from "react-i18next";
import { fetchApi } from "../../lib/api";
import { toast } from "sonner";
import {
  Clock,
  Bell,
  Settings,
  Building2,
  CreditCard,
  Shield,
  ShieldCheck,
  HardDriveDownload,
  Upload,
  Lock,
  CheckCircle2,
  FolderOpen,
  RotateCcw,
  Save,
  AlertTriangle,
  BookOpen,
} from "lucide-react";
import { UserManualSection } from "./UserManualSection";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TimePicker } from "@/components/ui/time-picker";

function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(isoString) {
  if (!isoString) return "Never";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString();
}

export function SettingsTab({ initialSection = null, onSectionHandled } = {}) {
  const { t } = useTranslation();
  const [activeSection, setActiveSection] = useState(initialSection || 'school');

  const [schoolData, setSchoolData] = useState({
    name: "Elite Driving School",
    mobile: "+1 (555) 123-4567",
    address: "",
    email: "",
    reminderDays: 10,
    enableOnboardingMsg: true,
    enableReminderMsg: true,
    enableCompletionMsg: true,
    workingStartTime: "09:00",
    workingEndTime: "19:00",
    enableAttendanceReminder: true,
    reminderBeforeMinutes: 60,
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [backingUp, setBackingUp] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pendingRestoreFile, setPendingRestoreFile] = useState(null);
  const [pendingLocalBackupName, setPendingLocalBackupName] = useState(null);
  const [backupStatus, setBackupStatus] = useState(null);
  const [backupPrefs, setBackupPrefs] = useState({
    autoBackupEnabled: true,
    maxBackups: 10,
    customBackupDir: "",
    reminderEnabled: true,
    reminderIntervalDays: 7,
  });
  const [savingBackupPrefs, setSavingBackupPrefs] = useState(false);
  const [runningLocalBackup, setRunningLocalBackup] = useState(false);
  const [waLockEnabled, setWaLockEnabled] = useState(null);
  const [licenseInfo, setLicenseInfo] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
      onSectionHandled?.();
    }
  }, [initialSection, onSectionHandled]);

  const loadBackupStatus = async () => {
    try {
      const res = await fetchApi("/backup/status");
      const data = await res.json();
      if (data?.success && data?.data) {
        setBackupStatus(data.data);
        if (data.data.settings) {
          setBackupPrefs({
            autoBackupEnabled: data.data.settings.autoBackupEnabled ?? true,
            maxBackups: data.data.settings.maxBackups ?? 10,
            customBackupDir: data.data.settings.customBackupDir || "",
            reminderEnabled: data.data.settings.reminderEnabled ?? true,
            reminderIntervalDays: data.data.settings.reminderIntervalDays ?? 7,
          });
        }
      }
    } catch {
      // Ignore transient errors on initial load
    }
  };

  useEffect(() => {
    fetchApi("/school-setup")
      .then(res => res.json())
      .then(data => {
        if (data.success && data.data) {
          setSchoolData({
            name: data.data.school_name || "",
            mobile: data.data.contact_Number || "",
            address: data.data.address || "",
            email: data.data.support_Email || "",
            reminderDays: data.data.reminderDays ?? 10,
            enableOnboardingMsg: data.data.enableOnboardingMsg ?? true,
            enableReminderMsg: data.data.enableReminderMsg ?? true,
            enableCompletionMsg: data.data.enableCompletionMsg ?? true,
            workingStartTime: data.data.workingStartTime || "09:00",
            workingEndTime: data.data.workingEndTime || "19:00",
            enableAttendanceReminder: data.data.enableAttendanceReminder ?? true,
            reminderBeforeMinutes: data.data.reminderBeforeMinutes ?? 60,
          });
        }
      })
      .catch(console.error);

    fetchApi("/whatsapp/lock-status")
      .then(res => res.json())
      .then(data => {
        if (data?.status && data?.data) {
          setWaLockEnabled(Boolean(data.data.hasLock));
        }
      })
      .catch(() => {});

    fetchApi("/demo-status")
      .then(res => res.json())
      .then(data => {
        if (data?.success) {
          setLicenseInfo(data);
        }
      })
      .catch(() => {});

    loadBackupStatus();
  }, []);

  const handleDownloadBackup = async () => {
    if (backingUp) return;
    setBackingUp(true);
    try {
      const res = await fetchApi("/backup/download");
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData.message || "Failed to download backup.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `school-desk-backup-${new Date().toISOString().slice(0, 10)}.db`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Database backup downloaded! Save or move it to your USB Pendrive.");
      loadBackupStatus();
    } catch (err) {
      console.error("Backup download error:", err);
      toast.error("Error downloading database backup.");
    } finally {
      setBackingUp(false);
    }
  };

  const handleConfirmRestore = async () => {
    if ((!pendingRestoreFile && !pendingLocalBackupName) || restoring) return;
    setRestoring(true);
    try {
      let res;
      if (pendingLocalBackupName) {
        res = await fetchApi("/backup/restore-local", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: pendingLocalBackupName }),
        });
      } else {
        const formData = new FormData();
        formData.append("dbfile", pendingRestoreFile);
        res = await fetchApi("/backup/restore", {
          method: "POST",
          body: formData,
        });
      }
      const data = await res.json();
      if (data.success) {
        toast.success(
          data.safetyBackupFilename
            ? `Database restored! Previous database saved as ${data.safetyBackupFilename}. Restarting...`
            : "Database restored successfully! Restarting application..."
        );
        setPendingRestoreFile(null);
        setPendingLocalBackupName(null);
        if (window.ipc) {
          setTimeout(() => window.ipc.send("restart-app"), 900);
        } else {
          loadBackupStatus();
        }
      } else {
        toast.error(data.message || "Failed to restore database.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error restoring database.");
    } finally {
      setRestoring(false);
    }
  };

  const handleRunLocalBackup = async () => {
    if (runningLocalBackup) return;
    setRunningLocalBackup(true);
    try {
      const res = await fetchApi("/backup/run", { method: "POST" });
      const data = await res.json();
      if (data?.success) {
        if (data.data) setBackupStatus(data.data);
        toast.success(data.message || "Safe backup created!");
        if (data.backup?.customDirError) {
          toast.warning(`Saved locally, but custom folder failed: ${data.backup.customDirError}`);
        }
      } else {
        toast.error(data?.message || "Failed to create local backup.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to create local backup.");
    } finally {
      setRunningLocalBackup(false);
    }
  };

  const saveBackupPrefsPayload = async (nextPrefs, successMessage = "Backup & reminder preferences saved!") => {
    if (savingBackupPrefs) return false;
    setSavingBackupPrefs(true);
    try {
      const res = await fetchApi("/backup/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPrefs),
      });
      const data = await res.json();
      if (data?.success) {
        if (data.data) {
          setBackupStatus(data.data);
          if (data.data.settings) {
            setBackupPrefs({
              autoBackupEnabled: data.data.settings.autoBackupEnabled ?? true,
              maxBackups: data.data.settings.maxBackups ?? 10,
              customBackupDir: data.data.settings.customBackupDir || "",
              reminderEnabled: data.data.settings.reminderEnabled ?? true,
              reminderIntervalDays: data.data.settings.reminderIntervalDays ?? 7,
            });
          }
        }
        toast.success(successMessage);
        return true;
      } else {
        toast.error(data?.message || "Failed to save backup preferences.");
        return false;
      }
    } catch (err) {
      console.error(err);
      toast.error("Network error while saving backup preferences.");
      return false;
    } finally {
      setSavingBackupPrefs(false);
    }
  };

  const handleChooseCustomBackupFolder = async () => {
    if (!window.ipc?.invoke) {
      toast.info("Enter your destination folder path below and click Redirect Route.");
      return;
    }
    try {
      const result = await window.ipc.invoke("select-backup-folder");
      if (!result?.canceled && result?.path) {
        const nextPrefs = { ...backupPrefs, customBackupDir: result.path };
        setBackupPrefs(nextPrefs);
        await saveBackupPrefsPayload(
          nextPrefs,
          `Local backup route redirected to ${result.path}`
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Could not open folder picker.");
    }
  };

  const handleResetBackupRoute = async () => {
    const nextPrefs = { ...backupPrefs, customBackupDir: "" };
    setBackupPrefs(nextPrefs);
    await saveBackupPrefsPayload(nextPrefs, "Backup route reset to default userData/backups folder.");
  };

  const handleOpenBackupFolder = async (folderPath) => {
    try {
      if (window.ipc?.invoke) {
        const res = await window.ipc.invoke("open-backup-folder", folderPath);
        if (res?.success) return;
      }
      const apiRes = await fetchApi("/backup/open-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderPath }),
      });
      const data = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok || data?.success === false) {
        toast.error(data?.message || "Could not open backup folder.");
      }
    } catch (err) {
      console.error(err);
      toast.error("Could not open backup folder.");
    }
  };

  const handleSaveBackupPrefs = async () => {
    await saveBackupPrefsPayload(backupPrefs);
  };

  const handleTestNotification = async () => {
    try {
      const res = await fetchApi("/test-attendance-reminder", { method: "POST" });
      const data = await res.json();
      if (data && data.status) {
        window.ipc?.send("show-notification", {
          title: "⏰ Attendance Reminder",
          body: `Working day ends at ${schoolData.workingEndTime || "19:00"}. Today's employee attendance has not been marked yet! Please record attendance to maintain accurate records.`,
        });
        toast.success("Desktop notification sent! Check your system notification banner.");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to trigger test notification");
    }
  };

  const handleSaveSchool = async () => {
    if (!schoolData.name.trim() || !schoolData.mobile.trim()) {
      toast.error("School Name and Contact Phone are required.");
      return;
    }
    setSaving(true);
    setSaveMessage("");
    try {
      const res = await fetchApi("/school-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(schoolData)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success !== false) {
        setSaveMessage("Saved successfully!");
        toast.success("School settings saved!");
        setTimeout(() => setSaveMessage(""), 3000);
      } else {
        toast.error(data.message || "Failed to save school settings.");
      }
    } catch (e) {
      console.error(e);
      toast.error("Network error while saving school settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row gap-6 h-full">
      {/* {t("Settings")} Sidebar */}
      <div className="w-full md:w-64 shrink-0">
        <div className="bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm p-4 transition-colors duration-300">
          <h2 className="text-sm font-bold text-gray-400 dark:text-[#5a5f6e] uppercase tracking-wider mb-4 px-3">{t("Configuration")}</h2>
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => setActiveSection('school')}
              className={`w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeSection === 'school'
                  ? 'bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c]'
                  : 'text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734]'
              }`}
            >
              <Building2 className="w-[18px] h-[18px] mr-3 shrink-0" />
              {t("School Profile")}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('notifications')}
              className={`w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeSection === 'notifications'
                  ? 'bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c]'
                  : 'text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734]'
              }`}
            >
              <Bell className="w-[18px] h-[18px] mr-3 shrink-0" />
              {t("Notifications")}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('billing')}
              className={`w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeSection === 'billing'
                  ? 'bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c]'
                  : 'text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734]'
              }`}
            >
              <CreditCard className="w-[18px] h-[18px] mr-3 shrink-0" />
              {t("Billing & Licensing")}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('security')}
              className={`w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeSection === 'security'
                  ? 'bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c]'
                  : 'text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734]'
              }`}
            >
              <Shield className="w-[18px] h-[18px] mr-3 shrink-0" />
              {t("Security")}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('manual')}
              className={`w-full flex items-center px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                activeSection === 'manual'
                  ? 'bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c]'
                  : 'text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734]'
              }`}
            >
              <BookOpen className="w-[18px] h-[18px] mr-3 shrink-0" />
              {t("User Manual")}
            </button>
          </nav>
        </div>
      </div>

      {/* {t("Settings")} Content Area */}
      <div className="flex-1 bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm overflow-hidden transition-colors duration-300">
        
        {activeSection === 'school' && (
          <div className="p-5 sm:p-8">
            <div className="mb-6 sm:mb-8">
              <h2 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#c1552c]/10 dark:bg-[#c1552c]/20 text-[#c1552c] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </span>
                <span>{t("School Profile")}</span>
              </h2>
              <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1">
                {t("Manage your driving school details, operating hours, and reminder schedule.")}
              </p>
            </div>

            <div className="space-y-6 max-w-4xl">
              {/* Form Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1.5">
                    {t("School Name")}
                  </label>
                  <input
                    type="text"
                    value={schoolData.name}
                    placeholder="e.g. Elite Driving School"
                    onChange={e => setSchoolData({ ...schoolData, name: e.target.value })}
                    className="w-full bg-gray-50/50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg px-4 py-2.5 text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 dark:placeholder-[#5a5f6e] focus:outline-none focus:ring-2 focus:ring-[#c1552c] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1.5">
                    {t("Support Email")}
                  </label>
                  <input
                    type="email"
                    value={schoolData.email}
                    placeholder="support@yourschool.com"
                    onChange={e => setSchoolData({ ...schoolData, email: e.target.value })}
                    className="w-full bg-gray-50/50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg px-4 py-2.5 text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 dark:placeholder-[#5a5f6e] focus:outline-none focus:ring-2 focus:ring-[#c1552c] transition-colors"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1.5">
                    {t("Office Address")}
                  </label>
                  <input
                    type="text"
                    value={schoolData.address}
                    placeholder="123 Main Road, City, State"
                    onChange={e => setSchoolData({ ...schoolData, address: e.target.value })}
                    className="w-full bg-gray-50/50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg px-4 py-2.5 text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 dark:placeholder-[#5a5f6e] focus:outline-none focus:ring-2 focus:ring-[#c1552c] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1.5">
                    {t("Contact Phone")}
                  </label>
                  <input
                    type="text"
                    value={schoolData.mobile}
                    placeholder="+91 98765 43210"
                    onChange={e => setSchoolData({ ...schoolData, mobile: e.target.value })}
                    className="w-full bg-gray-50/50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg px-4 py-2.5 text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 dark:placeholder-[#5a5f6e] focus:outline-none focus:ring-2 focus:ring-[#c1552c] transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-[#cfd3da] mb-1.5">
                    {t("Global Payment Reminder Delay (Days)")}
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="number"
                      min={0}
                      value={schoolData.reminderDays}
                      onChange={e => setSchoolData({ ...schoolData, reminderDays: parseInt(e.target.value, 10) || 0 })}
                      className="w-24 bg-gray-50/50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg px-4 py-2.5 text-sm text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c] transition-colors"
                    />
                    <span className="text-sm text-gray-500 dark:text-[#8a8d96]">
                      {t("Days after Course Start")}
                    </span>
                  </div>
                </div>

                {/* Working Hours & Daily Attendance Reminder Settings */}
                <div className="md:col-span-2 pt-5 border-t border-gray-100 dark:border-[#2c3242]">
                  <div className="bg-orange-50/35 dark:bg-[#171a22]/70 p-5 rounded-xl border border-orange-200/70 dark:border-[#2c3242] space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      <div>
                        <h4 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#c1552c] shrink-0" />
                          <span>{t("Working Hours & End-of-Day Attendance Reminder")}</span>
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-1">
                          {t("Set your daily operating hours. A reminder triggers")} {schoolData.reminderBeforeMinutes || 60} {t("mins before closing if staff attendance has not been recorded.")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <label
                          htmlFor="enableAttendanceReminder"
                          className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-[#cfd3da] cursor-pointer select-none whitespace-nowrap"
                        >
                          <input
                            type="checkbox"
                            id="enableAttendanceReminder"
                            checked={schoolData.enableAttendanceReminder}
                            onChange={e => setSchoolData({ ...schoolData, enableAttendanceReminder: e.target.checked })}
                            className="w-4 h-4 accent-[#c1552c] rounded border-gray-300 dark:border-[#3a3d45] cursor-pointer"
                          />
                          <span>{t("Enable Daily Reminder")}</span>
                        </label>
                        <button
                          type="button"
                          onClick={handleTestNotification}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#c1552c]/10 hover:bg-[#c1552c]/20 text-[#c1552c] border border-[#c1552c]/25 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                          title="Send a sample notification right now to see how it looks"
                        >
                          <Bell className="w-3.5 h-3.5 shrink-0" />
                          <span>{t("Test Notification")}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                      <div>
                        <label htmlFor="workingStartTime" className="block text-xs font-semibold text-gray-700 dark:text-[#cfd3da] mb-1.5 whitespace-nowrap">
                          {t("Work Start Time")}
                        </label>
                        <TimePicker
                          id="workingStartTime"
                          value={schoolData.workingStartTime}
                          onChange={val => setSchoolData({ ...schoolData, workingStartTime: val })}
                        />
                      </div>

                      <div>
                        <label htmlFor="workingEndTime" className="block text-xs font-semibold text-gray-700 dark:text-[#cfd3da] mb-1.5 whitespace-nowrap">
                          {t("Work End / Closing Time")}
                        </label>
                        <TimePicker
                          id="workingEndTime"
                          value={schoolData.workingEndTime}
                          onChange={val => setSchoolData({ ...schoolData, workingEndTime: val })}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-700 dark:text-[#cfd3da] mb-1.5 whitespace-nowrap">
                          {t("Reminder Trigger Window")}
                        </label>
                        <Select
                          value={String(schoolData.reminderBeforeMinutes ?? 60)}
                          onValueChange={val => setSchoolData({ ...schoolData, reminderBeforeMinutes: parseInt(val, 10) })}
                        >
                          <SelectTrigger className="w-full h-9 rounded-lg border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] text-sm text-gray-900 dark:text-[#f2e9de] focus:ring-[#c1552c]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent
                            position="popper"
                            className="w-[var(--radix-select-trigger-width)] bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242] text-gray-900 dark:text-[#f2e9de]"
                          >
                            <SelectItem value="30">30 mins before closing</SelectItem>
                            <SelectItem value="45">45 mins before closing</SelectItem>
                            <SelectItem value="60">60 mins (1 hour) before closing</SelectItem>
                            <SelectItem value="90">90 mins (1.5 hours) before closing</SelectItem>
                            <SelectItem value="120">2 hours before closing</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-gray-200 dark:border-[#2c3242] flex items-center justify-end gap-4">
                {saveMessage && <span className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">{saveMessage}</span>}
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveSchool}
                  className="bg-[#c1552c] hover:bg-[#a64724] disabled:opacity-50 text-white font-semibold rounded-lg px-6 py-2.5 text-sm transition-colors duration-200 shadow-md shadow-[#c1552c]/20 cursor-pointer"
                >
                  {saving ? "Saving..." : t("Save Changes")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Notifications & WhatsApp Automations */}
        {activeSection === 'notifications' && (
          <div className="p-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] flex items-center">
                  <svg className="w-6 h-6 mr-2 text-green-500" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.052 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"/></svg>
                  WhatsApp Automations
                </h2>
                <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1">Configure automated messaging via WhatsApp Business API.</p>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-sm font-medium text-gray-600 dark:text-[#cfd3da]">API Status:</span>
                <span className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 px-2 py-1 rounded text-xs font-bold">Connected</span>
              </div>
            </div>

            <div className="space-y-4">
              
              {/* Automation 2: Joined / Onboarding */}
              <div className={`border rounded-xl p-5 transition-colors ${schoolData.enableOnboardingMsg ? 'border-[#c1552c]/30 bg-orange-50/10 dark:bg-orange-900/10' : 'border-gray-200 dark:border-[#3a3d45] bg-gray-50/50 dark:bg-[#171a22]/50'}`}>
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-[#f2e9de]">1. Welcome & Onboarding</h3>
                    <p className="text-xs text-gray-500 dark:text-[#8a8d96]">Trigger: Student successfully enrolls.</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={schoolData.enableOnboardingMsg}
                    aria-label={t("Welcome & Onboarding")}
                    onClick={() => setSchoolData({...schoolData, enableOnboardingMsg: !schoolData.enableOnboardingMsg})}
                    className={`w-10 h-5 rounded-full relative cursor-pointer shadow-inner transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c] ${schoolData.enableOnboardingMsg ? 'bg-[#c1552c]' : 'bg-gray-300 dark:bg-gray-600'}`}
                  >
                    <span className={`w-4 h-4 bg-white rounded-full absolute top-0.5 shadow transition-transform ${schoolData.enableOnboardingMsg ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>
                <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#3a3d45] rounded-lg p-3 relative opacity-80">
                  <span className="absolute -top-2.5 left-3 bg-white dark:bg-[#1e222d] px-1 text-[10px] uppercase font-bold tracking-wider text-gray-400">Template Message</span>
                  <p className="text-sm text-gray-700 dark:text-[#cfd3da]">"🎉 Welcome to [School]! Hello [Name], your driving course enrollment has been successfully completed..."</p>
                </div>
              </div>

              {/* Automation 3: Payment Reminder */}
              <div className={`border rounded-xl p-5 transition-colors ${schoolData.enableReminderMsg ? 'border-[#c1552c]/30 bg-orange-50/10 dark:bg-orange-900/10' : 'border-gray-200 dark:border-[#3a3d45] bg-gray-50/50 dark:bg-[#171a22]/50'}`}>
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-[#f2e9de]">2. Balance Payment Reminder</h3>
                    <p className="text-xs text-gray-500 dark:text-[#8a8d96]">Trigger: {schoolData.reminderDays} days after course start.</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={schoolData.enableReminderMsg}
                    aria-label={t("Balance Payment Reminder")}
                    onClick={() => setSchoolData({...schoolData, enableReminderMsg: !schoolData.enableReminderMsg})}
                    className={`w-10 h-5 rounded-full relative cursor-pointer shadow-inner transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c] ${schoolData.enableReminderMsg ? 'bg-[#c1552c]' : 'bg-gray-300 dark:bg-gray-600'}`}
                  >
                    <span className={`w-4 h-4 bg-white rounded-full absolute top-0.5 shadow transition-transform ${schoolData.enableReminderMsg ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>
                <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#3a3d45] rounded-lg p-3 relative opacity-80">
                  <span className="absolute -top-2.5 left-3 bg-white dark:bg-[#1e222d] px-1 text-[10px] uppercase font-bold tracking-wider text-gray-400">Template Message</span>
                  <p className="text-sm text-gray-700 dark:text-[#cfd3da]">"Hello [Name], This is a friendly reminder from [School] regarding your pending payment..."</p>
                </div>
              </div>

              {/* Automation 4: Course Completed */}
              <div className={`border rounded-xl p-5 transition-colors ${schoolData.enableCompletionMsg ? 'border-[#c1552c]/30 bg-orange-50/10 dark:bg-orange-900/10' : 'border-gray-200 dark:border-[#3a3d45] bg-gray-50/50 dark:bg-[#171a22]/50'}`}>
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-[#f2e9de]">3. Course Completion</h3>
                    <p className="text-xs text-gray-500 dark:text-[#8a8d96]">Trigger: On course completion date.</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={schoolData.enableCompletionMsg}
                    aria-label={t("Course Completion")}
                    onClick={() => setSchoolData({...schoolData, enableCompletionMsg: !schoolData.enableCompletionMsg})}
                    className={`w-10 h-5 rounded-full relative cursor-pointer shadow-inner transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c] ${schoolData.enableCompletionMsg ? 'bg-[#c1552c]' : 'bg-gray-300 dark:bg-gray-600'}`}
                  >
                    <span className={`w-4 h-4 bg-white rounded-full absolute top-0.5 shadow transition-transform ${schoolData.enableCompletionMsg ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>
                <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#3a3d45] rounded-lg p-3 relative opacity-80">
                  <span className="absolute -top-2.5 left-3 bg-white dark:bg-[#1e222d] px-1 text-[10px] uppercase font-bold tracking-wider text-gray-400">Template Message</span>
                  <p className="text-sm text-gray-700 dark:text-[#cfd3da]">"Hello [Name], 🎉 Congratulations on completing your driving course with [School]!..."</p>
                </div>
              </div>

              {/* Automation 4: End-of-Day Attendance Reminder */}
              <div className={`border rounded-xl p-5 transition-colors ${schoolData.enableAttendanceReminder ? 'border-[#c1552c]/30 bg-orange-50/10 dark:bg-orange-900/10' : 'border-gray-200 dark:border-[#3a3d45] bg-gray-50/50 dark:bg-[#171a22]/50'}`}>
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-[#f2e9de] flex items-center">
                      <Clock className="w-4 h-4 mr-1.5 text-[#c1552c]" /> 4. End-of-Day Attendance Reminder
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-[#8a8d96]">
                      Trigger: {schoolData.reminderBeforeMinutes || 60} mins before closing time ({schoolData.workingEndTime || "19:00"}) if today's employee attendance has not been recorded.
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <button
                      type="button"
                      onClick={handleTestNotification}
                      className="px-2.5 py-1 bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#3a3d45] hover:border-[#c1552c] text-[#c1552c] text-xs font-bold rounded-lg shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <Bell className="w-3 h-3" />
                      <span>Test Alert</span>
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={schoolData.enableAttendanceReminder}
                      aria-label={t("End-of-Day Attendance Reminder")}
                      onClick={() => setSchoolData({...schoolData, enableAttendanceReminder: !schoolData.enableAttendanceReminder})}
                      className={`w-10 h-5 rounded-full relative cursor-pointer shadow-inner transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c] ${schoolData.enableAttendanceReminder ? 'bg-[#c1552c]' : 'bg-gray-300 dark:bg-gray-600'}`}
                    >
                      <span className={`w-4 h-4 bg-white rounded-full absolute top-0.5 shadow transition-transform ${schoolData.enableAttendanceReminder ? 'right-0.5' : 'left-0.5'}`} />
                    </button>
                  </div>
                </div>
                <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#3a3d45] rounded-lg p-3 relative opacity-80">
                  <span className="absolute -top-2.5 left-3 bg-white dark:bg-[#1e222d] px-1 text-[10px] uppercase font-bold tracking-wider text-gray-400">Desktop Notification & Banner Alert</span>
                  <p className="text-sm text-gray-700 dark:text-[#cfd3da]">
                    "⏰ Attendance Reminder: Working day ends at {schoolData.workingEndTime || '19:00'}. Today's employee attendance has not been marked yet! Please record attendance to maintain accurate salary & work records."
                  </p>
                </div>
              </div>

              <div className="pt-6 border-t border-gray-200 dark:border-[#2c3242] flex items-center justify-end gap-4 mt-6">
                {saveMessage && <span className="text-sm text-green-600 dark:text-green-400 font-medium">{saveMessage}</span>}
                <button disabled={saving} onClick={handleSaveSchool} className="bg-[#c1552c] hover:bg-[#a64724] disabled:opacity-50 text-white font-medium rounded-lg px-6 py-2 transition-colors duration-200 shadow-md shadow-[#c1552c]/20">
                  {saving ? "Saving..." : t("Save Changes")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Billing Section */}
        {activeSection === 'billing' && (
          <div className="p-5 sm:p-8">
            <div className="flex items-center justify-between mb-6 sm:mb-8">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#c1552c]/10 dark:bg-[#c1552c]/20 text-[#c1552c] flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5" />
                  </span>
                  <span>{t("Billing & Licensing")}</span>
                </h2>
                <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1">Manage your software license and API usage costs.</p>
              </div>
            </div>

            <div className="space-y-6">
              {/* Software License */}
              <div className="bg-gradient-to-r from-[#c1552c]/10 via-orange-50/70 to-amber-50/50 dark:from-[#c1552c]/20 dark:via-[#232734] dark:to-[#1e222d] border border-[#c1552c]/25 dark:border-[#c1552c]/30 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 dark:text-[#f2e9de]">Driving School Pro License</h3>
                    <p className="text-sm text-gray-600 dark:text-[#a8967b] mt-1">Full access to CRM, Scheduling, Attendance, Payroll, and Analytics.</p>
                  </div>
                  <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-2">
                    <div className="flex sm:flex-col items-baseline sm:items-end gap-2 sm:gap-0">
                      <span className="text-sm font-medium text-gray-400 dark:text-[#8a8d96] line-through">₹15,999</span>
                      <div className="text-2xl font-black text-[#c1552c]">₹11,499</div>
                    </div>
                    {licenseInfo?.isDemo ? (
                      <span className="inline-block px-2.5 py-0.5 bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-xs font-bold rounded-full whitespace-nowrap">
                        {licenseInfo.isExpired
                          ? "Trial Expired"
                          : `Trial (${licenseInfo.remainingDays}d left)`}
                      </span>
                    ) : (
                      <span className="inline-block px-2.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold rounded-full whitespace-nowrap">
                        Active License
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* WhatsApp Charges */}
              <div className="border border-gray-200 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] rounded-xl p-6">
                <div className="flex items-center mb-4">
                  <svg className="w-5 h-5 mr-2 text-green-500" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884Z"/></svg>
                  <h3 className="font-bold text-gray-900 dark:text-[#f2e9de]">WhatsApp API Usage & Charges</h3>
                </div>
                <div className="bg-orange-50 dark:bg-orange-900/10 border border-orange-100 dark:border-orange-900/30 rounded-lg p-4 mb-4">
                  <p className="text-sm text-orange-800 dark:text-orange-300">
                    <strong>Note:</strong> WhatsApp messages are charged separately based on Meta's official pricing. The first 1,000 Service conversations per month are free. Utility and Marketing templates incur per-message costs according to Meta's regional rates.
                  </p>
                </div>
                
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-[#3a3d45]">
                  <h4 className="text-sm font-bold text-gray-700 dark:text-[#cfd3da] mb-2 uppercase tracking-wide">Terms & Conditions</h4>
                  <ul className="space-y-2 text-xs text-gray-500 dark:text-[#8a8d96] list-disc pl-4">
                    <li>WhatsApp message delivery is dependent on Meta's servers and the recipient's network connectivity. Delivery is not guaranteed in 100% of cases.</li>
                    <li>If a student's number is invalid, blocked, or if they have not used WhatsApp recently, the message may fail to deliver.</li>
                    <li>Automated messages rely on approved templates. Altering templates without Meta's approval may result in message failures.</li>
                    <li>Our platform integrates directly with Meta's Official API. We are not responsible for account bans or restrictions placed by WhatsApp due to spam complaints.</li>
                  </ul>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Security Section */}
        {activeSection === 'security' && (
          <div className="p-5 sm:p-8">
            <div className="flex items-center justify-between mb-6 sm:mb-8">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#c1552c]/10 dark:bg-[#c1552c]/20 text-[#c1552c] flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </span>
                  <span>{t("Security & Data Backup")}</span>
                </h2>
                <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1">
                  {t("Manage data protection, local backups, and system security.")}
                </p>
              </div>
            </div>

            <div className="space-y-5">
              {/* Data Backup */}
              <div className="border border-gray-200 dark:border-[#2c3242] bg-gray-50/40 dark:bg-[#171a22]/60 rounded-xl p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 bg-[#c1552c]/10 dark:bg-[#c1552c]/20 text-[#c1552c] rounded-xl flex items-center justify-center shrink-0">
                    <HardDriveDownload className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-bold text-gray-900 dark:text-[#f2e9de]">
                      {t("Local Database Backup (Pendrive)")}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1 leading-relaxed">
                      {t("Your data is stored locally on this device. Save a snapshot to your local backup folder, export a copy to your USB Pendrive, or restore from a saved .db file.")}
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 mt-4">
                      <button
                        type="button"
                        onClick={handleRunLocalBackup}
                        disabled={runningLocalBackup}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg px-4 py-2 text-sm transition-colors shadow-sm disabled:opacity-60 cursor-pointer"
                      >
                        <Save className="w-4 h-4 shrink-0" />
                        <span>{runningLocalBackup ? t("Backing up...") : t("Save Safe Backup")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadBackup}
                        disabled={backingUp}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap bg-[#c1552c] hover:bg-[#a64724] text-white font-semibold rounded-lg px-4 py-2 text-sm transition-colors shadow-sm shadow-[#c1552c]/20 disabled:opacity-60 cursor-pointer"
                      >
                        <HardDriveDownload className="w-4 h-4 shrink-0" />
                        <span>{backingUp ? t("Exporting...") : t("Sync to Pendrive")}</span>
                      </button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        id="db-upload"
                        className="hidden"
                        accept=".db,.sqlite,application/octet-stream"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            setPendingLocalBackupName(null);
                            setPendingRestoreFile(file);
                          }
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={restoring}
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-300 font-semibold rounded-lg px-4 py-2 text-sm transition-colors border border-rose-200 dark:border-rose-800/60 disabled:opacity-60 cursor-pointer"
                      >
                        <Upload className="w-4 h-4 shrink-0" />
                        <span>{restoring ? t("Restoring...") : t("Restore from Pendrive")}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Backup Status Summary */}
                {backupStatus && (
                  <div className="mt-5 pt-4 border-t border-gray-200 dark:border-[#2c3242] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] rounded-lg p-3">
                      <p className="text-gray-500 dark:text-[#8a8d96] font-medium">{t("Database Size")}</p>
                      <p className="font-bold text-gray-900 dark:text-[#f2e9de] mt-0.5">
                        {formatBytes(backupStatus.dbSizeBytes)}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] rounded-lg p-3">
                      <p className="text-gray-500 dark:text-[#8a8d96] font-medium">{t("Last Auto-Backup")}</p>
                      <p className="font-bold text-gray-900 dark:text-[#f2e9de] mt-0.5 truncate" title={formatDateTime(backupStatus.lastAutoBackupAt)}>
                        {formatDateTime(backupStatus.lastAutoBackupAt)}
                      </p>
                    </div>
                    <div className="bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] rounded-lg p-3">
                      <p className="text-gray-500 dark:text-[#8a8d96] font-medium">{t("Last Manual / Safe Export")}</p>
                      <p className="font-bold text-gray-900 dark:text-[#f2e9de] mt-0.5 truncate" title={formatDateTime(backupStatus.lastManualBackupAt)}>
                        {formatDateTime(backupStatus.lastManualBackupAt)}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Automatic Backup & Redirectable Route */}
              <div className="border border-gray-200 dark:border-[#2c3242] bg-white dark:bg-[#1e222d] rounded-xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-[#f2e9de]">
                      {t("Auto-Backup & Safe Storage Protection")}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-0.5">
                      {t("Automatically keeps rolling snapshots in your local backup folder and lets you redirect backups to any safe folder or USB drive.")}
                    </p>
                  </div>
                  {(backupStatus?.activeBackupDir || backupStatus?.defaultBackupDir) && (
                    <button
                      type="button"
                      onClick={() => handleOpenBackupFolder(backupStatus.activeBackupDir || backupStatus.defaultBackupDir)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border border-gray-200 dark:border-[#2c3242] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] transition-colors shrink-0 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{t("Open Backup Folder")}</span>
                    </button>
                  )}
                </div>

                {/* Active Local Backup Route Banner */}
                {(backupStatus?.activeBackupDir || backupStatus?.defaultBackupDir) && (
                  <div className="bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242] rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-gray-800 dark:text-[#cfd3da]">
                          {t("Active Local Backup Route")}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            backupStatus.isRedirected
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {backupStatus.isRedirected ? t("Redirected") : t("Default")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenBackupFolder(backupStatus.activeBackupDir || backupStatus.defaultBackupDir)}
                        className="text-left text-xs text-[#c1552c] hover:underline break-all cursor-pointer font-mono"
                        title={t("Click to open folder")}
                      >
                        {backupStatus.activeBackupDir || backupStatus.defaultBackupDir}
                      </button>
                      {backupStatus.dbPath && (
                        <p className="text-[11px] text-gray-500 dark:text-[#8a8d96] mt-1.5 break-all">
                          <span className="font-semibold text-gray-700 dark:text-[#cfd3da]">{t("Database File:")} </span>
                          <span className="font-mono">{backupStatus.dbPath}</span>
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[11px] text-gray-500 dark:text-[#8a8d96]">
                        <span className="font-semibold text-gray-700 dark:text-[#cfd3da]">{t("Folders:")}</span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] font-mono">auto/</span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] font-mono">manual/</span>
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] font-mono">pre-restore/</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleChooseCustomBackupFolder}
                        disabled={savingBackupPrefs}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#c1552c]/10 hover:bg-[#c1552c]/20 text-[#c1552c] transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>{t("Redirect Route")}</span>
                      </button>
                      {backupStatus.isRedirected && (
                        <button
                          type="button"
                          onClick={handleResetBackupRoute}
                          disabled={savingBackupPrefs}
                          className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-200 dark:border-[#2c3242] text-gray-600 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#232734] transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {t("Reset Default")}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between gap-4 border border-gray-200 dark:border-[#2c3242] rounded-lg p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-[#f2e9de]">
                        {t("Daily Automatic Local Backup")}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-[#8a8d96]">
                        {t("Save a clean SQLite snapshot every 24 hours automatically.")}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={backupPrefs.autoBackupEnabled}
                      onChange={(e) => setBackupPrefs({ ...backupPrefs, autoBackupEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#c1552c] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 border border-gray-200 dark:border-[#2c3242] rounded-lg p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-[#f2e9de]">
                        {t("Rolling Backups to Keep")}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-[#8a8d96]">
                        {t("Older automatic backups are pruned safely.")}
                      </p>
                    </div>
                    <Select
                      value={String(backupPrefs.maxBackups)}
                      onValueChange={(val) => setBackupPrefs({ ...backupPrefs, maxBackups: Number(val) })}
                    >
                      <SelectTrigger className="w-[120px] h-9 rounded-lg border-gray-200 dark:border-[#2c3242] bg-gray-50 dark:bg-[#171a22] text-sm text-gray-900 dark:text-[#f2e9de]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242] text-gray-900 dark:text-[#f2e9de]"
                      >
                        {[5, 10, 15, 20, 30].map((count) => (
                          <SelectItem key={count} value={String(count)}>
                            {count} {t("files")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between gap-4 border border-gray-200 dark:border-[#2c3242] rounded-lg p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-[#f2e9de]">
                        {t("Backup Reminder Alert")}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-[#8a8d96]">
                        {t("Show a reminder banner & notification when a backup is due.")}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={backupPrefs.reminderEnabled}
                      onChange={(e) => setBackupPrefs({ ...backupPrefs, reminderEnabled: e.target.checked })}
                      className="w-4 h-4 accent-[#c1552c] cursor-pointer shrink-0"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-4 border border-gray-200 dark:border-[#2c3242] rounded-lg p-3.5">
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-[#f2e9de]">
                        {t("Reminder Frequency")}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-[#8a8d96]">
                        {t("How often to remind you if no safe backup is saved.")}
                      </p>
                    </div>
                    <Select
                      value={String(backupPrefs.reminderIntervalDays)}
                      onValueChange={(val) => setBackupPrefs({ ...backupPrefs, reminderIntervalDays: Number(val) })}
                      disabled={!backupPrefs.reminderEnabled}
                    >
                      <SelectTrigger className="w-[160px] h-9 rounded-lg border-gray-200 dark:border-[#2c3242] bg-gray-50 dark:bg-[#171a22] text-sm text-gray-900 dark:text-[#f2e9de]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent
                        position="popper"
                        className="bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242] text-gray-900 dark:text-[#f2e9de]"
                      >
                        <SelectItem value="1">{t("Daily (1 day)")}</SelectItem>
                        <SelectItem value="3">{t("Every 3 days")}</SelectItem>
                        <SelectItem value="7">{t("Weekly (7 days)")}</SelectItem>
                        <SelectItem value="14">{t("Every 14 days")}</SelectItem>
                        <SelectItem value="30">{t("Monthly (30 days)")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Redirect Local Backup Route (Custom Safe Folder) */}
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-900 dark:text-[#f2e9de]">
                    {t("Redirect Local Backup Route (Documents, Cloud Drive, or USB Pendrive)")}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={backupPrefs.customBackupDir}
                      onChange={(e) => setBackupPrefs({ ...backupPrefs, customBackupDir: e.target.value })}
                      placeholder={t("e.g. /Users/name/Documents/SchoolDeskBackups")}
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-[#2c3242] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleChooseCustomBackupFolder}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold rounded-lg border border-gray-200 dark:border-[#2c3242] bg-gray-50 dark:bg-[#232734] text-gray-800 dark:text-[#f2e9de] hover:bg-gray-100 dark:hover:bg-[#2c3242] cursor-pointer"
                      >
                        <FolderOpen className="w-4 h-4" />
                        <span>{t("Choose Folder")}</span>
                      </button>
                      {backupPrefs.customBackupDir && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenBackupFolder(backupPrefs.customBackupDir)}
                            className="px-3 py-2 text-sm font-medium rounded-lg border border-gray-200 dark:border-[#2c3242] text-gray-600 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] cursor-pointer"
                          >
                            {t("Open")}
                          </button>
                          <button
                            type="button"
                            onClick={handleResetBackupRoute}
                            className="px-3 py-2 text-sm font-medium rounded-lg border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          >
                            {t("Clear")}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {backupStatus?.lastCustomBackupError && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t("Custom backup folder warning:")} {backupStatus.lastCustomBackupError}</span>
                    </p>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveBackupPrefs}
                    disabled={savingBackupPrefs}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#c1552c] hover:bg-[#a64724] text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savingBackupPrefs ? t("Saving...") : t("Save Backup Preferences")}</span>
                  </button>
                </div>

                {/* Saved Rolling Backups List */}
                {backupStatus?.backups?.length > 0 && (
                  <div className="pt-4 border-t border-gray-200 dark:border-[#2c3242]">
                    <h4 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de] mb-3">
                      {t("Recent Local Backup Snapshots")} ({backupStatus.backups.length})
                    </h4>
                    <div className="divide-y divide-gray-100 dark:divide-[#2c3242] border border-gray-200 dark:border-[#2c3242] rounded-lg max-h-60 overflow-y-auto">
                      {backupStatus.backups.map((b) => (
                        <div key={b.filename} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-900 dark:text-[#f2e9de] truncate">
                                {b.filename}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                b.type === "pre-restore"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                                  : b.type === "manual"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              }`}>
                                {b.type}
                              </span>
                            </div>
                            <p className="text-gray-500 dark:text-[#8a8d96] mt-0.5">
                              {b.subfolder ? `${b.subfolder}/ · ` : ""}{formatDateTime(b.createdAt)} · {formatBytes(b.sizeBytes)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPendingRestoreFile(null);
                              setPendingLocalBackupName(b.filename);
                            }}
                            disabled={restoring}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-gray-200 dark:border-[#2c3242] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#232734] font-semibold shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t("Restore")}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* WhatsApp Setup Lock Status */}
              <div className="border border-gray-200 dark:border-[#2c3242] bg-gray-50/40 dark:bg-[#171a22]/60 rounded-xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 bg-amber-500/10 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900 dark:text-[#f2e9de]">
                        {t("WhatsApp Setup Password Lock")}
                      </h3>
                      <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1">
                        {t("Protects WhatsApp API credentials, Switch Off Mode, monthly budgets, and templates from unauthorized edits.")}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap self-start sm:self-center shrink-0 border ${
                      waLockEnabled
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60"
                        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        waLockEnabled ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    {waLockEnabled === null
                      ? t("Checking...")
                      : waLockEnabled
                      ? t("Password Protected")
                      : t("Setup Required in WhatsApp Tab")}
                  </span>
                </div>
              </div>

              {/* Data Privacy & Compliance */}
              <div className="border border-gray-200 dark:border-[#2c3242] bg-white dark:bg-[#1e222d] rounded-xl p-5 sm:p-6">
                <div className="flex items-start gap-4 mb-4">
                  <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-[#f2e9de]">Data Privacy & Security</h3>
                    <p className="text-sm text-gray-500 dark:text-[#8a8d96] mt-1">Information on how your student records are protected.</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100 dark:border-[#2c3242]">
                  <ul className="space-y-3 text-sm text-gray-600 dark:text-[#cfd3da]">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span><strong className="text-gray-900 dark:text-[#f2e9de]">Local-First Storage:</strong> All student and instructor data remains exclusively on this device. No central cloud servers store your school's private CRM data.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span><strong className="text-gray-900 dark:text-[#f2e9de]">WhatsApp Meta Encryption:</strong> Messages sent through the official Meta API are processed securely by WhatsApp infrastructure.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span><strong className="text-gray-900 dark:text-[#f2e9de]">Access Control:</strong> Administrative settings and API tokens are protected with a password lock to prevent unauthorized changes.</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Restore Confirmation Dialog */}
        <AlertDialog
          open={Boolean(pendingRestoreFile || pendingLocalBackupName)}
          onOpenChange={(open) => {
            if (!open && !restoring) {
              setPendingRestoreFile(null);
              setPendingLocalBackupName(null);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("Restore Database Backup?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {t("Restoring")} <strong className="text-foreground">{pendingLocalBackupName || pendingRestoreFile?.name}</strong> {t("will replace all current students, instructors, schedules, and settings on this device and restart the application. A safety snapshot of your current database will be saved automatically before restoring.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={restoring}>{t("Cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmRestore}
                disabled={restoring}
                className="bg-[#c1552c] hover:bg-[#a64724] text-white"
              >
                {restoring ? t("Restoring...") : t("Restore & Restart")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* User Manual & Software Handbook */}
        {activeSection === 'manual' && (
          <UserManualSection
            schoolName={schoolData.name}
            onEditSchoolProfile={() => setActiveSection('school')}
          />
        )}

        {/* Fallback for other sections */}
        {activeSection !== 'school' && activeSection !== 'notifications' && activeSection !== 'billing' && activeSection !== 'security' && activeSection !== 'manual' && (
          <div className="h-full min-h-[400px] flex flex-col items-center justify-center text-gray-400 dark:text-[#5a5f6e]">
            <Settings className="w-12 h-12 mb-4 opacity-40" aria-hidden="true" />
            <h2 className="text-lg font-medium text-gray-600 dark:text-[#a8967b] capitalize">{activeSection} Preferences</h2>
            <p className="mt-1 text-sm">Configure your {activeSection} settings here.</p>
          </div>
        )}

      </div>
    </div>
  );
}
