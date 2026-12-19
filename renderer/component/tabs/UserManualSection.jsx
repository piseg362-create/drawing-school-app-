import React, { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import {
  BookOpen,
  Search,
  Sparkles,
  Phone,
  Copy,
  MessageCircle,
  Download,
  Building2,
  Users,
  ClipboardCheck,
  Calendar,
  Car,
  Package,
  IndianRupee,
  Award,
  CreditCard,
  ShieldCheck,
  Keyboard,
  UserPlus,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  LayoutDashboard,
} from "lucide-react";

const CATEGORIES = [
  { id: "all", label: "All Modules" },
  { id: "students", label: "Students & Docs" },
  { id: "operations", label: "Fleet & Attendance" },
  { id: "finance", label: "Finance & Tax" },
  { id: "system", label: "Automation & Security" },
];

const MANUAL_MODULES = [
  {
    id: "dashboard",
    category: "operations",
    icon: LayoutDashboard,
    color: "text-[#c1552c] bg-[#c1552c]/10",
    title: "Overview Dashboard & Smart Alerts",
    badge: "Shortcut: Cmd/Ctrl + K",
    summary:
      "Real-time command center tracking active students, today's driving batches, pending fee alerts, and weekly activity charts.",
    steps: [
      "Open Dashboard to inspect Active Students, Today's Schedule, Weekly Classes Activity, and Needs Attention counters.",
      "Click Needs Attention alerts to jump directly to overdue student fees, attendance reminders, or upcoming license tests.",
      "Use Quick Shortcuts or press Cmd/Ctrl + K anywhere to search tabs and run actions instantly.",
    ],
  },
  {
    id: "students",
    category: "students",
    icon: Users,
    color: "text-blue-600 bg-blue-500/10",
    title: "Student Enrollment & Multi-Student Batching",
    badge: "Up to 5 students/slot",
    summary:
      "Guided 3-step admission wizard with course packages, car & instructor assignment, installment tracking, and shared batch slots.",
    steps: [
      "Click + Add Student in Students tab and enter Name, Mobile, Photo (with built-in crop & resize), and Referral/Discount info if any.",
      "Select a Training Package, Vehicle, and Time Slot (each batch supports up to 4-5 students simultaneously).",
      "Enter Initial Paid Amount or collect partial installments; remaining dues automatically calculate payment progress.",
    ],
  },
  {
    id: "id-card",
    category: "students",
    icon: CreditCard,
    color: "text-indigo-600 bg-indigo-500/10",
    title: "Student Photo ID Card & Back Attendance Sheet",
    badge: "3:4 Photo Crop + PDF",
    summary:
      "Generate crisp two-sided Student ID & Practical Attendance Cards with student portrait photo and numbered Day 1..N check boxes.",
    steps: [
      "Open any Student Profile and click Student ID Card.",
      "Upload or adjust the student portrait using the interactive Photo Crop & Resize tool for sharp PDF output.",
      "Download the A4 / Wallet-size cutout PDF (Front: Photo, Student ID, Batch & Validity; Back: numbered light boxes from Day 1 to package duration) or share directly on WhatsApp.",
    ],
  },
  {
    id: "certificates",
    category: "students",
    icon: Award,
    color: "text-amber-600 bg-amber-500/10",
    title: "Completion Certificate Studio (5 Templates)",
    badge: "5 Designer Styles",
    summary:
      "Issue verifiable course completion certificates in 5 distinct design themes alongside practical skill mastery checklists.",
    steps: [
      "Inside Student Profile -> Training Progress & Milestones, tick verified practical driving skills (e.g., Clutch Control, Parallel Parking).",
      "Click Download Completion Certificate to launch the Certificate Studio.",
      "Preview and switch between 5 professional templates, verify trainer remarks/issue date, and export print-ready PDF.",
    ],
  },
  {
    id: "enquiries",
    category: "students",
    icon: UserPlus,
    color: "text-purple-600 bg-purple-500/10",
    title: "Enquiries CRM & Optional Referral / Discount Tracker",
    badge: "Lead-to-Student",
    summary:
      "Capture walk-in and phone enquiries, schedule follow-ups, apply optional coupon/referral discounts, and convert leads in 1 click.",
    steps: [
      "Log every prospective inquiry under Enquiries with preferred course, contact mobile, and follow-up date.",
      "Update pipeline stage (New, Contacted, Converted, Lost) as your team follows up.",
      "When converting or enrolling, apply an optional referral code / custom discount only if offered (never forced).",
    ],
  },
  {
    id: "attendance",
    category: "operations",
    icon: ClipboardCheck,
    color: "text-emerald-600 bg-emerald-500/10",
    title: "Student & Instructor Attendance + Missed Day Backfill",
    badge: "Auto Payroll Link",
    summary:
      "Daily & monthly registers for students and instructors, automated end-of-day reminder, and backdated missed attendance tools.",
    steps: [
      "Student Attendance: Mark Present/Absent by batch or date — attended count automatically updates each student's completion meter.",
      "Instructor Attendance: Use Daily view (with direct Date Jump picker) or Monthly Register (click any '-' day cell directly to edit).",
      "Add Missed Attendance: Use the Add Missed Attendance modal to backfill a single missed day or multi-day range without losing existing marks; Salary & Payroll update automatically.",
    ],
  },
  {
    id: "payroll",
    category: "finance",
    icon: IndianRupee,
    color: "text-teal-600 bg-teal-500/10",
    title: "Instructor Payroll, Advances & Extra Payments",
    badge: "Pro-Rated Salary",
    summary:
      "Calculate monthly instructor salaries directly from recorded Present, Half-Day, and Paid/Unpaid Leave logs.",
    steps: [
      "Open Instructors or Attendance -> Monthly Register and click Calculate Salary for any staff member.",
      "Choose calculation basis (30 days vs. actual calendar days), Paid/Unpaid Leave toggle, and deductions/bonuses.",
      "Record mid-month Salary Advances or Extra Payments; settled cycles automatically sync into Financials Expenses.",
    ],
  },
  {
    id: "finance",
    category: "finance",
    icon: IndianRupee,
    color: "text-[#c1552c] bg-[#c1552c]/10",
    title: "Financials, Branded GST Invoices & 1-Click CA Export",
    badge: "Invoices + CA Bundle",
    summary:
      "Track Daily/Weekly/Monthly revenue, operational & payroll expenses, net profit, branded PDF tax invoices, and Accountant exports.",
    steps: [
      "Monitor KPIs (Daily, Weekly, Monthly Revenue, Total Expenses, Net Profit, and Outstanding Fees) in Revenue & Profit.",
      "Collect pending fee installments directly from Outstanding Fees or log fuel/repair/rent entries in Expenses.",
      "Open Invoices & CA Export to configure your school logo, GSTIN, CGST/SGST rate, signature stamp, invoice prefix, and download GST PDFs or period CA CSV/PDF bundles.",
    ],
  },
  {
    id: "fleet-vehicles",
    category: "operations",
    icon: Car,
    color: "text-sky-600 bg-sky-500/10",
    title: "Vehicles Fleet & Maintenance Alerts",
    badge: "Insurance & Service",
    summary:
      "Manage training cars with transmission type, license plate, mileage tracking, service reminders, and assigned instructors.",
    steps: [
      "Add vehicles with Make/Model, License Plate, Year, Transmission (Manual/Automatic), and Status.",
      "Track Maintenance Alerts, insurance/PUC validity, and edit or archive vehicles anytime.",
      "Link any Vehicle when logging Fuel or Repair expenses in Financials to monitor per-car operating costs.",
    ],
  },
  {
    id: "packages",
    category: "operations",
    icon: Package,
    color: "text-violet-600 bg-violet-500/10",
    title: "Course Packages Catalog (Full CRUD)",
    badge: "Add / Edit / Delete",
    summary:
      "Create, edit, activate/deactivate, or delete driving training packages with custom fees and course durations (in days).",
    steps: [
      "Open Packages and click + Add Package to define package name, total fee (INR), and duration in days (e.g., 15 or 21 days).",
      "Edit existing package prices, durations, or Active status anytime without breaking past student enrollments.",
      "Package durations automatically power Student Completion %, end dates, and Day 1..N back-side ID card boxes.",
    ],
  },
  {
    id: "schedule-calendar",
    category: "operations",
    icon: Calendar,
    color: "text-cyan-600 bg-cyan-500/10",
    title: "Batch Schedule, Calendar & RTO License Tests",
    badge: "Slot Conflict Guard",
    summary:
      "Visual batch slot occupancy (4-5 students per batch), full training calendar view, and Driving License Test tracking.",
    steps: [
      "Check Schedule to inspect time slots, assigned vehicles, and instructors across the day without double-booking accidents.",
      "Use Calendar to view daily schedules, course completion dates, and upcoming RTO test events.",
      "Schedule License Tests directly from Student Profile and trigger WhatsApp notifications for test dates.",
    ],
  },
  {
    id: "whatsapp",
    category: "system",
    icon: MessageCircle,
    color: "text-[#128C7E] bg-[#128C7E]/10",
    title: "WhatsApp Business Automation, Safe Mode & Lock",
    badge: "Budget & PIN Guard",
    summary:
      "Connect WhatsApp Business API to send automated onboarding, fee due, and license test reminders protected by spend caps & PIN lock.",
    steps: [
      "Connect your Meta WhatsApp credentials in WhatsApp Setup and configure daily/monthly budget caps in Safe Mode.",
      "Toggle Switch Off Mode anytime to pause outbound automation without affecting local records.",
      "Set a WhatsApp Lock Password under Security to prevent unauthorized changes or token viewing.",
    ],
  },
  {
    id: "backup-shortcuts",
    category: "system",
    icon: ShieldCheck,
    color: "text-emerald-600 bg-emerald-500/10",
    title: "Offline Safe Backups (Pendrive Sync) & Shortcuts",
    badge: "Ctrl/Cmd + S",
    summary:
      "Local-first encrypted storage outside the app folder, rolling auto-snapshots, external folder/Pendrive sync, and keyboard shortcuts.",
    steps: [
      "Press Ctrl+S (or Cmd+S on Mac) anytime to trigger an immediate Safe Backup to your protected local backup folder.",
      "Configure rolling snapshot retention and an optional custom Pendrive/External backup folder under Settings -> Security.",
      "Before restoring any .db snapshot, the system automatically saves a pre-restore safety backup and auto-heals legacy schemas.",
    ],
  },
];

const SHORTCUTS_LIST = [
  { keys: "Ctrl / Cmd + K", desc: "Open Quick Jump Command Palette" },
  { keys: "Ctrl / Cmd + S", desc: "Save Safe Database Backup Immediately" },
  { keys: "Alt / Option + 1..9", desc: "Switch Between Main Tabs Quickly" },
  { keys: "Shift + ?", desc: "Open Keyboard Shortcuts Cheatsheet" },
];

function resolveStoredUserName() {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "";
    const u = JSON.parse(raw);
    const direct =
      u?.name ||
      u?.fullName ||
      u?.ownerName ||
      u?.username ||
      u?.firstName ||
      "";
    if (String(direct).trim()) return String(direct).trim();
    if (u?.email && String(u.email).includes("@")) {
      return String(u.email).split("@")[0];
    }
    return "";
  } catch {
    return "";
  }
}

function resolveStoredBusinessName() {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return "";
    const u = JSON.parse(raw);
    return String(u?.businessName || u?.schoolName || u?.companyName || "").trim();
  } catch {
    return "";
  }
}

export function UserManualSection({ schoolName = "", onEditSchoolProfile }) {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [expandedIds, setExpandedIds] = useState(() => new Set(["students", "finance", "backup-shortcuts"]));
  const [customOperatorName, setCustomOperatorName] = useState("");

  const storedUserName = resolveStoredUserName();
  const storedBusinessName = resolveStoredBusinessName();

  const resolvedUserName =
    customOperatorName.trim() || storedUserName || "School Administrator";
  const hasRealSchoolName = Boolean(
    (schoolName && schoolName.trim()) || storedBusinessName
  );
  const resolvedSchoolName =
    (schoolName && schoolName.trim()) ||
    storedBusinessName ||
    "Your Driving School";

  const filteredModules = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return MANUAL_MODULES.filter((mod) => {
      if (activeCategory !== "all" && mod.category !== activeCategory) return false;
      if (!q) return true;
      return (
        mod.title.toLowerCase().includes(q) ||
        mod.summary.toLowerCase().includes(q) ||
        mod.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [searchTerm, activeCategory]);

  const toggleCard = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedIds(new Set(MANUAL_MODULES.map((m) => m.id)));
  };

  const collapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText("8421679469");
      toast.success("Enquiry number 8421679469 copied!");
    } catch {
      toast.info("Support Number: 8421679469");
    }
  };

  const handleExportManualPdf = () => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(30, 34, 45);
    doc.rect(0, 0, pageW, 38, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(`${resolvedSchoolName} — Software User Manual`, 14, 14);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(220, 224, 232);
    doc.text(`Prepared for User: ${resolvedUserName}`, 14, 21);
    doc.text(
      `Developed & Supported by: Vedayana Technology Private Limited  |  Enquiry: +91 8421679469`,
      14,
      28
    );

    autoTable(doc, {
      startY: 44,
      head: [["Module", "Summary & How to Use"]],
      body: MANUAL_MODULES.map((m, idx) => [
        `${idx + 1}. ${m.title}\n(${m.badge})`,
        `${m.summary}\n• ${m.steps.join("\n• ")}`,
      ]),
      headStyles: { fillColor: [193, 85, 44], textColor: 255, fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 3.5, valign: "top" },
      columnStyles: { 0: { cellWidth: 58, fontStyle: "bold" } },
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 8,
      head: [["Keyboard Shortcut", "Action"]],
      body: SHORTCUTS_LIST.map((s) => [s.keys, s.desc]),
      headStyles: { fillColor: [30, 34, 45], fontSize: 9 },
      styles: { fontSize: 8.5 },
    });

    doc.save(`${resolvedSchoolName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-user-manual.pdf`);
    toast.success("Personalized User Manual PDF downloaded!");
  };

  return (
    <div className="p-5 sm:p-7 space-y-5">
      {/* 1. Personalized Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1b1f2a] via-[#262b39] to-[#4a2318] text-white p-6 sm:p-7 shadow-md border border-white/10">
        {/* Subtle decorative glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-[#c1552c]/25 blur-3xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t("Interactive Software Handbook")}</span>
            </div>

            <div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                {t("Welcome")}, {resolvedUserName}
              </h2>
              <p className="text-xs sm:text-sm text-white/75 mt-1">
                Complete step-by-step guide for managing{" "}
                <span className="text-white font-semibold">{resolvedSchoolName}</span>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-white/90 pt-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/25 border border-white/10 font-semibold">
                <Building2 className="w-3.5 h-3.5 text-amber-300" />
                <span>{resolvedSchoolName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/25 border border-white/10 font-semibold">
                <BookOpen className="w-3.5 h-3.5 text-emerald-300" />
                <span>{MANUAL_MODULES.length} Modules Covered</span>
              </span>
              {!hasRealSchoolName && onEditSchoolProfile && (
                <button
                  type="button"
                  onClick={onEditSchoolProfile}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white font-bold transition-colors cursor-pointer"
                >
                  <span>Set School Name →</span>
                </button>
              )}
            </div>

            {!storedUserName && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] text-white/70">
                  User name not found — display as:
                </span>
                <input
                  type="text"
                  value={customOperatorName}
                  onChange={(e) => setCustomOperatorName(e.target.value)}
                  placeholder="Enter your name (optional)"
                  className="px-2.5 py-1 text-xs rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-white/50 focus:outline-none focus:border-amber-300"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col items-stretch sm:items-start lg:items-end gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportManualPdf}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#c1552c] hover:bg-[#a64724] active:scale-[0.99] text-white text-xs sm:text-sm font-bold shadow-md transition-all cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{t("Download Handbook (PDF)")}</span>
            </button>
            <span className="text-[11px] text-white/65 lg:text-right">
              Includes shortcuts & support details
            </span>
          </div>
        </div>
      </div>

      {/* 2. Company & Enquiry Support Card (Vedayana Technology Private Limited) */}
      <div className="rounded-2xl border border-[#c1552c]/25 bg-gradient-to-r from-orange-50/80 via-white to-amber-50/50 dark:from-[#261c19] dark:via-[#1e222d] dark:to-[#1a202c] p-5 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#c1552c] to-[#9b3d1b] text-white flex items-center justify-center shrink-0 shadow-sm font-black text-lg">
              V
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#c1552c]">
                {t("Software Publisher & Technical Enquiry Desk")}
              </p>
              <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-[#f2e9de]">
                Vedayana Technology Private Limited
              </h3>
              <p className="text-xs text-gray-600 dark:text-[#cfd3da] mt-0.5">
                {t("License activation, onboarding training, custom updates & technical support.")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="tel:+918421679469"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
              <span>+91 8421679469</span>
            </a>
            <button
              type="button"
              onClick={handleCopyPhone}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#171a22] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] text-xs font-semibold cursor-pointer whitespace-nowrap"
              title="Copy enquiry number"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </button>
            <a
              href="https://wa.me/918421679469"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#128C7E] hover:bg-[#0e7065] text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Support</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>
        </div>
      </div>

      {/* 3. Stacked Search + Category Filter Bar (Full-Width Search so input never squishes) */}
      <div className="bg-gray-50/90 dark:bg-[#171a22] p-4 rounded-2xl border border-gray-200 dark:border-[#2c3242] space-y-3">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t("Search any feature in this software (e.g., GST invoice, photo ID card, missed attendance, Ctrl+S backup)...")}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-gray-200 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#c1552c] shadow-2xs"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeCategory === cat.id
                    ? "bg-[#c1552c] text-white shadow-xs"
                    : "bg-white dark:bg-[#1e222d] text-gray-600 dark:text-[#cfd3da] border border-gray-200 dark:border-[#2c3242] hover:border-[#c1552c]/40 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={expandedIds.size === MANUAL_MODULES.length ? collapseAll : expandAll}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#c1552c] bg-orange-50/70 dark:bg-[#c1552c]/15 hover:bg-orange-100 dark:hover:bg-[#c1552c]/25 transition-colors cursor-pointer"
          >
            {expandedIds.size === MANUAL_MODULES.length ? "Collapse All" : "Expand All Guides"}
          </button>
        </div>
      </div>

      {/* 4. Interactive Feature Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {filteredModules.length === 0 ? (
          <div className="lg:col-span-2 py-10 text-center text-sm text-gray-500 border border-dashed border-gray-200 dark:border-[#2c3242] rounded-2xl">
            No manual sections matched &ldquo;{searchTerm}&rdquo;. Try another keyword.
          </div>
        ) : (
          filteredModules.map((mod) => {
            const Icon = mod.icon;
            const isExpanded = expandedIds.has(mod.id) || Boolean(searchTerm.trim());

            return (
              <div
                key={mod.id}
                className={`rounded-2xl border bg-white dark:bg-[#1e222d] overflow-hidden transition-all duration-200 ${
                  isExpanded
                    ? "border-[#c1552c]/45 shadow-sm"
                    : "border-gray-200 dark:border-[#2c3242] hover:border-[#c1552c]/35 hover:shadow-xs"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleCard(mod.id)}
                  className="w-full p-4 sm:p-5 flex items-start justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${mod.color}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-sm text-gray-900 dark:text-[#f2e9de]">
                          {mod.title}
                        </h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 dark:bg-[#171a22] text-gray-600 dark:text-[#a8967b] border border-gray-200 dark:border-[#2c3242]">
                          {mod.badge}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-gray-500 dark:text-[#8a8d96]">
                        {mod.summary}
                      </p>
                    </div>
                  </div>
                  <span className="p-1 rounded-lg bg-gray-50 dark:bg-[#171a22] text-gray-400 shrink-0 mt-0.5">
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[#c1552c]" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-gray-100 dark:border-[#2c3242] bg-gray-50/70 dark:bg-[#171a22]/70 space-y-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                      How to use
                    </p>
                    {mod.steps.map((step, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 text-xs leading-relaxed text-gray-700 dark:text-[#cfd3da]"
                      >
                        <span className="w-5 h-5 rounded-full bg-[#c1552c]/12 text-[#c1552c] font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 5. Keyboard Shortcuts Quick Strip */}
      <div className="rounded-xl border border-gray-200 dark:border-[#2c3242] bg-gray-50/80 dark:bg-[#171a22] p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <Keyboard className="w-4 h-4 text-[#c1552c]" />
          <h3 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de]">
            {t("Power-User Keyboard Shortcuts")}
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SHORTCUTS_LIST.map((item) => (
            <div
              key={item.keys}
              className="p-2.5 rounded-lg bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242] flex flex-col gap-1"
            >
              <kbd className="inline-block self-start px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-gray-100 dark:bg-[#171a22] text-[#c1552c] border border-gray-200 dark:border-[#3a3d45]">
                {item.keys}
              </kbd>
              <span className="text-[11px] text-gray-600 dark:text-[#8a8d96]">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Attribution */}
      <div className="text-center text-[11px] text-gray-400 dark:text-[#8a8d96] pt-2">
        <BookOpen className="w-3.5 h-3.5 inline mr-1 -mt-0.5 text-[#c1552c]" />
        Licensed to <strong className="text-gray-600 dark:text-[#cfd3da]">{resolvedSchoolName}</strong>{" "}
        ({resolvedUserName}) · Crafted by{" "}
        <strong className="text-gray-600 dark:text-[#cfd3da]">
          Vedayana Technology Private Limited
        </strong>{" "}
        · Enquiry: <strong className="text-[#c1552c]">8421679469</strong>
      </div>
    </div>
  );
}
