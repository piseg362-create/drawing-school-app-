"use client";
import React, { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "../../component/theme/ThemeToggle";
import { CarLoader, CarLoaderCompact } from "../../component/loader/CarLoader";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import {
  LayoutDashboard,
  Users,
  ClipboardCheck,
  UserCheck,
  Car,
  Package,
  Clock,
  CalendarDays,
  MessageSquare,
  Link2,
  Settings,
  Menu,
  X,
  LogOut,
  BellRing,
  HardDriveDownload,
  ChevronLeft,
  Search,
  Keyboard,
  IndianRupee,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { matchGlobalShortcut } from "../lib/shortcuts";
import {
  CommandPaletteModal,
  KeyboardShortcutsModal,
} from "../component/KeyboardShortcutsModal";
import { OverviewTab } from "../component/tabs/OverviewTab";
import { StudentsTab } from "../component/tabs/StudentsTab";
import { InstructorsTab } from "../component/tabs/InstructorsTab";
import { VehiclesTab } from "../component/tabs/VehiclesTab";
import { PackagesTab } from "../component/tabs/PackagesTab";
import { ScheduleTab } from "../component/tabs/ScheduleTab";
import { SettingsTab } from "../component/tabs/SettingsTab";
import { MessagesTab } from "../component/tabs/MessagesTab";
import { WhatsAppTab } from "../component/tabs/WhatsAppTab";
import { CalendarTab } from "../component/tabs/CalendarTab";
import { AttendanceTab } from "../component/tabs/AttendanceTab";
import { FinanceTab } from "../component/tabs/FinanceTab";
import { EnquiriesTab } from "../component/tabs/EnquiriesTab";
import Index from "../component/setup";
import { LicensePaymentModal } from "../components/LicensePaymentModal";
import { fetchApi, clearAuthTokens } from "../lib/api";
import { LanguageSwitcher } from "@/component/LanguageSwitcher";

const NAV_ITEMS = [
  { id: "overview", label: "Dashboard", Icon: LayoutDashboard },
  { id: "students", label: "Students", Icon: Users },
  { id: "enquiries", label: "Enquiries", Icon: UserPlus },
  { id: "attendance", label: "Attendance", Icon: ClipboardCheck },
  { id: "instructors", label: "Instructors", Icon: UserCheck },
  { id: "vehicles", label: "Vehicles", Icon: Car },
  { id: "packages", label: "Packages", Icon: Package },
  { id: "finance", label: "Financials", Icon: IndianRupee },
  { id: "schedule", label: "Schedule", Icon: Clock },
  { id: "calendar", label: "Calendar", Icon: CalendarDays },
  { id: "messages", label: "Messages", Icon: MessageSquare },
  { id: "whatsapp", label: "WhatsApp Setup", Icon: Link2 },
  { id: "settings", label: "Settings", Icon: Settings },
];

export default function HomePage() {
  const { t } = useTranslation();
  const router = useRouter();

  const [serverData, setServerData] = useState(null);
  const [serverIp, setServerIp] = useState(null);

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [isLockedOut, setIsLockedOut] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [quickAction, setQuickAction] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [hoveredNav, setHoveredNav] = useState(null);
  const asideRef = useRef(null);

  const [user, setUser] = useState({});
  const [attendanceReminder, setAttendanceReminder] = useState(null);
  const [isReminderDismissed, setIsReminderDismissed] = useState(false);
  const [hasNotifiedDesktop, setHasNotifiedDesktop] = useState(false);
  const [backupReminder, setBackupReminder] = useState(null);
  const [isBackupBannerDismissed, setIsBackupBannerDismissed] = useState(false);
  const [hasNotifiedBackupDesktop, setHasNotifiedBackupDesktop] = useState(false);
  const [runningQuickBackup, setRunningQuickBackup] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShortcutsHelpOpen, setIsShortcutsHelpOpen] = useState(false);
  const [isMacPlatform, setIsMacPlatform] = useState(false);

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setIsMacPlatform(/Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || ""));
    }
  }, []);

  useEffect(() => {
    try {
      const savedCollapsed = localStorage.getItem("sidebarCollapsed");
      if (savedCollapsed === "true") {
        setIsSidebarCollapsed(true);
      } else if (typeof window !== "undefined" && window.innerWidth < 1100) {
        setIsSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen]);

  const toggleSidebarCollapse = () => {
    setHoveredNav(null);
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sidebarCollapsed", String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  // Poll Attendance Reminder Status (~1 hour before working day ends)
  useEffect(() => {
    let timer;
    const checkAttendanceStatus = async () => {
      try {
        const res = await fetchApi("/attendance-reminder-status");
        const data = await res.json();
        if (data && data.status) {
          setAttendanceReminder(data);

          if (data.reminderNeeded && !hasNotifiedDesktop) {
            setHasNotifiedDesktop(true);
            window.ipc?.send("show-notification", {
              title: "⏰ Attendance Reminder",
              body: data.message,
            });
          }
        }
      } catch (e) {
        console.error("Failed to check attendance reminder status:", e);
      }
    };

    if (isAuthenticated) {
      checkAttendanceStatus();
      timer = setInterval(checkAttendanceStatus, 60 * 1000);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isAuthenticated, hasNotifiedDesktop, activeTab]);

  // Poll Database Backup Reminder Status
  useEffect(() => {
    let timer;
    const checkBackupStatus = async () => {
      try {
        const res = await fetchApi("/backup/status");
        const data = await res.json();
        if (data?.success && data?.data) {
          setBackupReminder(data.data);
          if (!data.data.reminderNeeded) {
            setIsBackupBannerDismissed(false);
          } else if (!hasNotifiedBackupDesktop) {
            setHasNotifiedBackupDesktop(true);
            window.ipc?.send("show-notification", {
              title: "💾 Data Backup Reminder",
              body: data.data.message,
            });
          }
        }
      } catch (e) {
        console.error("Failed to check backup reminder status:", e);
      }
    };

    if (isAuthenticated) {
      checkBackupStatus();
      timer = setInterval(checkBackupStatus, 5 * 60 * 1000);
    }

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isAuthenticated, hasNotifiedBackupDesktop, activeTab]);

  const handleQuickLocalBackup = async () => {
    if (runningQuickBackup) return;
    setRunningQuickBackup(true);
    try {
      const res = await fetchApi("/backup/run", { method: "POST" });
      const data = await res.json();
      if (data?.success) {
        setBackupReminder(data.data || null);
        toast.success(data.message || "Database backup saved safely!");
      } else {
        toast.error(data?.message || "Failed to save database backup.");
      }
    } catch (e) {
      console.error("Quick backup error:", e);
      toast.error("Failed to save database backup.");
    } finally {
      setRunningQuickBackup(false);
    }
  };

  const handleDismissBackupReminder = async () => {
    setIsBackupBannerDismissed(true);
    try {
      await fetchApi("/backup/dismiss-reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours: 24 }),
      });
    } catch {
      // Non-fatal: banner already hidden locally
    }
  };

  useEffect(() => {
    // Check Authentication
    const isAuth = localStorage.getItem("isAuthenticated");
    if (!isAuth) {
      router.push("/login");
      return;
    }
    
    let parsedUser = null;
    try {
      const userStr = localStorage.getItem("user");
      if (userStr) {
        parsedUser = JSON.parse(userStr);
        setUser(parsedUser);
      }
    } catch (e) {
      console.error(e);
    }
    
    setIsAuthenticated(true);

    // Always check DB for demo status unless account already verified payment
    async function checkDemoStatus() {
      if (parsedUser?.isPaymentVerified) {
        setIsChecking(false);
        return;
      }
      try {
        const res = await fetchApi("/demo-status");
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.isExpired) {
            setIsLockedOut(true);
          }
        }
      } catch (error) {
        console.error("Failed to check demo status", error);
      } finally {
        setIsChecking(false);
      }
    }
    checkDemoStatus();

    // 1. Listen for the 'server-status' message from Electron
    const unsubscribe = window.ipc?.on("server-Internat-status", (data) => {
      setServerData(Boolean(data?.status));
    });

    // Listen for the Local IP address so we can show it to the Owner
    const unsubscribeIp = window.ipc?.on("server-local-ip", (data) => {
      setServerIp(`${data.ip}:${data.port}`);
    });

    // 2. Ask the Main Process for the current status now that we are listening
    window.ipc?.send("request-server-status");
    window.ipc?.send("request-local-ip");

    // 3. Listen for mid-session internet drops (if router crashes while app is running)
    const handleOffline = () => {
      setServerData(false);
    };
    const handleOnline = () => {
      setServerData(true);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    // 4. Clean up the listeners when the component unmounts
    return () => {
      if (unsubscribe) unsubscribe();
      if (unsubscribeIp) unsubscribeIp();
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [router]);

  const handleLogout = () => {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("isDemoMode");
    localStorage.removeItem("demoStartDate");
    localStorage.removeItem("user");
    clearAuthTokens();
    localStorage.removeItem("isSetupCompleted");
    setIsAuthenticated(false);
    window.location.href = "/login";
  };

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
  };

  useEffect(() => {
    if (!isAuthenticated || isLockedOut) return;

    const handleGlobalKeyDown = (event) => {
      const cmd = matchGlobalShortcut(event);
      if (!cmd) return;

      if (cmd.type === "ESCAPE") {
        if (isCommandPaletteOpen) {
          event.preventDefault();
          setIsCommandPaletteOpen(false);
        } else if (isShortcutsHelpOpen) {
          event.preventDefault();
          setIsShortcutsHelpOpen(false);
        }
        return;
      }

      event.preventDefault();

      switch (cmd.type) {
        case "OPEN_COMMAND_PALETTE":
          setIsShortcutsHelpOpen(false);
          setIsCommandPaletteOpen((prev) => !prev);
          break;
        case "TOGGLE_SHORTCUTS_HELP":
          setIsCommandPaletteOpen(false);
          setIsShortcutsHelpOpen((prev) => !prev);
          break;
        case "TOGGLE_SIDEBAR":
          toggleSidebarCollapse();
          break;
        case "SWITCH_TAB":
          handleSelectTab(cmd.tab);
          break;
        case "NEW_STUDENT":
          setQuickAction("new-student");
          handleSelectTab("students");
          break;
        case "OPEN_RTO_PIPELINE":
          setQuickAction("rto-pipeline");
          handleSelectTab("students");
          break;
        case "OPEN_SLOT_GRID":
          setQuickAction("slot-grid");
          handleSelectTab("schedule");
          break;
        case "OPEN_FINANCE":
          handleSelectTab("finance");
          break;
        case "RUN_QUICK_BACKUP":
          handleQuickLocalBackup();
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [
    isAuthenticated,
    isLockedOut,
    isCommandPaletteOpen,
    isShortcutsHelpOpen,
    runningQuickBackup,
  ]);

  if (isChecking || !isAuthenticated) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <CarLoader size={100} />
      </div>
    );
  }

  if (isLockedOut) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-50 dark:bg-[#12141a] font-sans">
        <div className="max-w-md w-full mx-4 p-8 bg-white dark:bg-[#1e222d] shadow-2xl rounded-2xl border border-gray-100 dark:border-[#2c3242] text-center space-y-6 animate-in fade-in zoom-in duration-500">
          <div className="mx-auto w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-500 rounded-full flex items-center justify-center mb-2">
            <svg
              className="w-8 h-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
            {t("Free Trial Concluded")}
          </h2>
          <p className="text-gray-600 dark:text-gray-400 text-sm">
            {t(
              "Your 15-day evaluation period has ended. To regain access to Driving School Pro and continue managing your business, please activate your license.",
            )}
          </p>
          <div className="pt-4 space-y-3">
            <button
              onClick={() => setShowPaymentModal(true)}
              className="w-full py-3 px-4 bg-[#c1552c] hover:bg-[#a84a26] text-white rounded-lg font-medium transition-colors shadow-lg shadow-[#c1552c]/20"
            >
              {t("Proceed to Payment")}
            </button>
            <button
              onClick={handleLogout}
              className="w-full py-3 px-4 text-sm font-medium text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
            >
              {t("Sign out")}
            </button>
          </div>
        </div>
        <LicensePaymentModal
          isOpen={showPaymentModal}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => window.location.reload()}
        />
      </div>
    );
  }

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeTab);

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-[#12141a] font-sans transition-colors duration-300 overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      <div
        className={`fixed inset-0 z-30 bg-black/50 backdrop-blur-[2px] md:hidden transition-opacity duration-300 ${
          isMobileMenuOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setIsMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar Navigation */}
      <aside
        ref={asideRef}
        aria-label={t("Main navigation")}
        className={`fixed inset-y-0 left-0 z-40 md:static md:z-20 flex flex-col bg-white dark:bg-[#1e222d] border-r border-gray-200 dark:border-[#2c3242] transition-[width,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
          isMobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        } ${isSidebarCollapsed ? "w-64 md:w-[76px]" : "w-64"}`}
      >
        {/* Floating Desktop Edge Toggle Pill */}
        <button
          type="button"
          onClick={toggleSidebarCollapse}
          className="hidden md:flex items-center justify-center absolute -right-3.5 top-5 z-30 w-7 h-7 rounded-full bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] text-gray-500 dark:text-[#a8967b] hover:text-[#c1552c] dark:hover:text-[#e0574a] hover:border-[#c1552c]/50 shadow-md hover:shadow-lg hover:scale-110 active:scale-95 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
          aria-label={isSidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          aria-expanded={!isSidebarCollapsed}
          title={isSidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")}
        >
          <ChevronLeft
            className={`w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSidebarCollapsed ? "rotate-180" : "rotate-0"
            }`}
          />
        </button>

        {/* Floating Tooltip when Collapsed */}
        {isSidebarCollapsed && hoveredNav && (
          <div
            role="tooltip"
            style={{ top: hoveredNav.top }}
            className="hidden md:flex items-center pointer-events-none absolute left-[84px] -translate-y-1/2 z-50 px-3 py-1.5 rounded-lg bg-gray-900 dark:bg-[#2a2f3d] text-white text-xs font-semibold whitespace-nowrap shadow-xl border border-gray-800 dark:border-[#3b4254] animate-in fade-in slide-in-from-left-1 duration-150"
          >
            <span className="absolute -left-1 w-2 h-2 rotate-45 bg-gray-900 dark:bg-[#2a2f3d] border-l border-b border-gray-800 dark:border-[#3b4254]" />
            <span>{hoveredNav.label}</span>
          </div>
        )}

        <div
          className={`h-16 flex items-center border-b border-gray-200 dark:border-[#2c3242] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden ${
            isSidebarCollapsed ? "px-5 md:px-3 justify-between md:justify-center" : "px-5 justify-between"
          }`}
        >
          <div
            className={`flex items-center min-w-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isSidebarCollapsed ? "gap-3 md:gap-0" : "gap-3"
            }`}
          >
            <div
              className={`shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isSidebarCollapsed ? "md:scale-90" : "scale-100"
              }`}
            >
              <CarLoaderCompact size={52} />
            </div>
            <span
              className={`font-bold text-base text-gray-900 dark:text-[#f2e9de] tracking-tight truncate transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isSidebarCollapsed
                  ? "md:opacity-0 md:max-w-0 md:-translate-x-2 md:pointer-events-none"
                  : "opacity-100 max-w-[160px] translate-x-0"
              }`}
              title={user.businessName || t("Driving School")}
            >
              {user.businessName ? t(user.businessName) : t("Driving School")}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-gray-500 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
            aria-label={t("Close menu")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav
          className="flex-1 p-3 space-y-1.5 overflow-y-auto overflow-x-hidden"
          aria-label={t("Sidebar sections")}
          onMouseLeave={() => setHoveredNav(null)}
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.Icon;
            const isActive = activeTab === item.id;
            const showFloatingTooltip = (e) => {
              if (!isSidebarCollapsed || !asideRef.current) return;
              const btnRect = e.currentTarget.getBoundingClientRect();
              const asideRect = asideRef.current.getBoundingClientRect();
              setHoveredNav({
                label: t(item.label),
                top: btnRect.top - asideRect.top + btnRect.height / 2,
              });
            };
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                onMouseEnter={showFloatingTooltip}
                onFocus={showFloatingTooltip}
                onBlur={() => setHoveredNav(null)}
                aria-current={isActive ? "page" : undefined}
                aria-label={t(item.label)}
                className={`group relative w-full flex items-center rounded-xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c] ${
                  isSidebarCollapsed
                    ? "px-3.5 md:px-0 md:justify-center py-2.5 gap-3 md:gap-0"
                    : "px-3.5 py-2.5 gap-3"
                } ${
                  isActive
                    ? "bg-[#c1552c] text-white shadow-md shadow-[#c1552c]/25"
                    : "text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734] hover:text-gray-900 dark:hover:text-[#f2e9de]"
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                    isActive ? "scale-105" : "group-hover:scale-110"
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`font-medium text-sm text-left whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isSidebarCollapsed
                      ? "md:opacity-0 md:max-w-0 md:-translate-x-2 md:pointer-events-none"
                      : "opacity-100 max-w-[165px] translate-x-0"
                  }`}
                >
                  {t(item.label)}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Connection Status in Sidebar */}
        <div
          className={`p-3.5 border-t border-gray-200 dark:border-[#2c3242] bg-gray-50 dark:bg-[#171a22] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden ${
            isSidebarCollapsed ? "md:px-2" : ""
          }`}
        >
          <div
            className={`flex items-center text-xs sm:text-sm transition-all duration-300 ${
              isSidebarCollapsed ? "justify-between md:justify-center gap-2 md:gap-0" : "justify-between gap-2"
            }`}
          >
            <span
              className={`text-gray-500 dark:text-[#8a8d96] whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isSidebarCollapsed
                  ? "md:opacity-0 md:max-w-0 md:-translate-x-2"
                  : "opacity-100 max-w-[100px] translate-x-0"
              }`}
            >
              {t("Network")}
            </span>
            <div
              className={`flex items-center transition-all duration-300 ${
                isSidebarCollapsed ? "space-x-1.5 md:space-x-0" : "space-x-1.5"
              } ${serverData ? "text-green-500" : "text-red-500"}`}
              title={
                serverIp
                  ? `${serverData ? t("Online") : t("Offline")} • ${t("Local IP")}: ${serverIp}`
                  : serverData
                  ? t("Online")
                  : t("Offline")
              }
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 transition-transform duration-300 ${
                  serverData ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]" : "bg-red-500"
                }`}
                aria-hidden="true"
              />
              <span
                className={`font-medium whitespace-nowrap overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isSidebarCollapsed
                    ? "md:opacity-0 md:max-w-0 md:-translate-x-2"
                    : "opacity-100 max-w-[80px] translate-x-0"
                }`}
              >
                {serverData ? t("Online") : t("Offline")}
              </span>
            </div>
          </div>
          {serverIp && (
            <div
              className={`text-xs text-gray-400 dark:text-[#5a5f6e] break-all overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isSidebarCollapsed
                  ? "md:opacity-0 md:max-h-0 md:mt-0"
                  : "opacity-100 max-h-10 mt-1.5"
              }`}
            >
              {t("Local IP")}: {serverIp}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Navbar */}
        <header className="h-16 flex items-center justify-between px-4 sm:px-6 lg:px-8 bg-white/80 dark:bg-[#1e222d]/80 backdrop-blur-md border-b border-gray-200 dark:border-[#2c3242] sticky top-0 z-10 transition-colors duration-300 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="md:hidden p-2 rounded-lg text-gray-600 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
              aria-label={t("Open menu")}
              aria-expanded={isMobileMenuOpen}
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-[#f2e9de] truncate">
              {activeNavItem
                ? t(activeNavItem.label)
                : t(activeTab.charAt(0).toUpperCase() + activeTab.slice(1))}
            </h1>
          </div>
          <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsCommandPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-xs font-medium text-gray-500 dark:text-[#8a8d96] hover:border-[#c1552c]/50 hover:text-gray-800 dark:hover:text-[#f2e9de] transition-colors cursor-pointer"
              title={t("Quick Search & Commands")}
            >
              <Search className="w-3.5 h-3.5 text-[#c1552c]" />
              <span>{t("Quick Jump...")}</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-bold rounded border border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] font-mono">
                {isMacPlatform ? "⌘K" : "Ctrl+K"}
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setIsShortcutsHelpOpen(true)}
              className="p-2 rounded-lg text-gray-500 dark:text-[#a8967b] hover:bg-gray-100 dark:hover:bg-[#232734] hover:text-[#c1552c] transition-colors cursor-pointer"
              title={`${t("Keyboard Shortcuts")} (?)`}
              aria-label={t("Keyboard Shortcuts")}
            >
              <Keyboard className="w-4 h-4" />
            </button>

            <LanguageSwitcher />
            <ThemeToggle />

            {/* User Profile & Logout */}
            <div className="flex items-center space-x-2.5 pl-1">
              <div
                className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#c1552c] to-[#e0574a] shadow-sm border-2 border-white dark:border-[#1e222d] flex items-center justify-center text-white text-sm font-bold select-none shrink-0"
                title={user?.businessName || user?.name || "Admin"}
              >
                {(user?.businessName || user?.name || "A").charAt(0).toUpperCase()}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 dark:text-[#a8967b] hover:text-[#c1552c] dark:hover:text-[#e0574a] transition-colors cursor-pointer rounded-md px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
                title={t("Logout")}
                aria-label={t("Logout")}
              >
                <LogOut className="w-4 h-4 sm:hidden" aria-hidden="true" />
                <span className="hidden sm:inline">{t("Logout")}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Attendance End-of-Day Reminder Banner */}
        {attendanceReminder?.reminderNeeded && !isReminderDismissed && (
          <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-[#c1552c] text-white px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md border-b border-orange-700/40 animate-in slide-in-from-top duration-300">
            <div className="flex items-center space-x-3">
              <span className="p-2 bg-white/20 rounded-full animate-pulse shrink-0">
                <BellRing className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs sm:text-sm font-bold tracking-tight">
                  {t("Working Day Ending Soon")} ({attendanceReminder.workingEndTime}) — {t("Attendance Not Marked!")}
                </p>
                <p className="text-[11px] text-white/90">
                  {attendanceReminder.pendingCount} / {attendanceReminder.totalEmployees} {t("employee(s) attendance has not been recorded for today.")}
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-2.5">
              <button
                type="button"
                onClick={() => handleSelectTab("attendance")}
                className="px-4 py-1.5 bg-white text-gray-900 hover:bg-orange-50 active:scale-95 text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {t("Mark Attendance Now")} →
              </button>
              <button
                type="button"
                onClick={() => setIsReminderDismissed(true)}
                className="p-1.5 hover:bg-white/20 rounded-md text-white/80 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                title={t("Dismiss for now")}
                aria-label={t("Dismiss for now")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Database Backup Reminder Banner */}
        {backupReminder?.reminderNeeded && !isBackupBannerDismissed && (
          <div className="bg-gradient-to-r from-slate-800 via-slate-900 to-[#3a241d] text-white px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 shadow-md border-b border-amber-500/30 animate-in slide-in-from-top duration-300">
            <div className="flex items-center space-x-3">
              <span className="p-2 bg-amber-500/20 text-amber-300 rounded-full shrink-0">
                <HardDriveDownload className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs sm:text-sm font-bold tracking-tight">
                  {t("Data Backup Reminder")} — {t("Protect Your School Data")}
                </p>
                <p className="text-[11px] text-white/85">
                  {backupReminder.message}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleQuickLocalBackup}
                disabled={runningQuickBackup}
                className="px-3.5 py-1.5 bg-[#c1552c] hover:bg-[#a64724] text-white text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {runningQuickBackup ? t("Backing up...") : t("Save Backup Now")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsInitialSection("security");
                  handleSelectTab("settings");
                }}
                className="px-3.5 py-1.5 bg-white text-gray-900 hover:bg-gray-100 text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer whitespace-nowrap"
              >
                {t("Backup Settings")} →
              </button>
              <button
                type="button"
                onClick={handleDismissBackupReminder}
                className="p-1.5 hover:bg-white/20 rounded-md text-white/80 hover:text-white transition-colors cursor-pointer"
                title={t("Remind me tomorrow")}
                aria-label={t("Remind me tomorrow")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Content */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
          {/* Dashboard Overview Content */}
          {activeTab === "overview" && (
            <OverviewTab
              onNavigate={(tab, action = null) => {
                setActiveTab(tab);
                setQuickAction(action);
              }}
            />
          )}

          {/* Students Content */}
          {activeTab === "students" && (
            <StudentsTab
              initialAction={quickAction}
              onActionHandled={() => setQuickAction(null)}
            />
          )}

          {/* Enquiries & Referrals CRM Content */}
          {activeTab === "enquiries" && (
            <EnquiriesTab
              onEnrollEnquiry={(enq) => {
                setQuickAction({ type: "convert-enquiry", enquiry: enq });
                setActiveTab("students");
              }}
            />
          )}

          {/* Attendance Content (Students and Staff) */}
          {activeTab === "attendance" && <AttendanceTab />}

          {/* Instructors Content */}
          {activeTab === "instructors" && <InstructorsTab />}

          {/* Vehicles Content */}
          {activeTab === "vehicles" && <VehiclesTab />}

          {/* Packages Content */}
          {activeTab === "packages" && <PackagesTab />}

          {/* Schedule Content */}
          {activeTab === "schedule" && (
            <ScheduleTab
              initialAction={quickAction}
              onActionHandled={() => setQuickAction(null)}
            />
          )}
          {activeTab === "finance" && (
            <FinanceTab
              initialSubTab={quickAction === "outstanding" ? "outstanding" : "analytics"}
            />
          )}
          {activeTab === "calendar" && <CalendarTab />}

          {/* Messages Content */}
          {activeTab === "messages" && <MessagesTab />}

          {/* WhatsApp Content */}
          {activeTab === "whatsapp" && <WhatsAppTab />}

          {/* Settings Content */}
          {activeTab === "settings" && (
            <SettingsTab
              initialSection={settingsInitialSection}
              onSectionHandled={() => setSettingsInitialSection(null)}
            />
          )}
        </div>
      </main>

      <Index></Index>

      <CommandPaletteModal
        open={isCommandPaletteOpen}
        onOpenChange={setIsCommandPaletteOpen}
        isMac={isMacPlatform}
        navItems={NAV_ITEMS}
        onSelectTab={handleSelectTab}
        onQuickAction={(tab, action) => {
          setQuickAction(action);
          handleSelectTab(tab);
        }}
        onRunBackup={handleQuickLocalBackup}
        onToggleSidebar={toggleSidebarCollapse}
        onOpenShortcuts={() => setIsShortcutsHelpOpen(true)}
      />

      <KeyboardShortcutsModal
        open={isShortcutsHelpOpen}
        onOpenChange={setIsShortcutsHelpOpen}
        isMac={isMacPlatform}
      />
    </div>
  );
}
