"use client";
import React, { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import {
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  AlertCircle,
  Plus,
  Download,
  FileSpreadsheet,
  Search,
  Trash2,
  CheckCircle2,
  Clock,
  CreditCard,
  Stamp,
  FileCheck,
  Building2,
  Save,
  Upload,
} from "lucide-react";
import {
  downloadBrandedInvoicePdf,
  downloadCaCsvBundle,
  downloadCaPdfBundle,
} from "@/lib/financeExportUtils";
import { fetchApi } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const EXPENSE_CATEGORIES = [
  "Fuel",
  "Maintenance",
  "Repairs",
  "Insurance",
  "Rent & Utilities",
  "Fines",
  "Cleaning",
  "Marketing",
  "Other",
];

const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Bank Transfer"];

function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function FinanceTab({ initialSubTab = "analytics" } = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [activeSubTab, setActiveSubTab] = useState(initialSubTab);
  const [trendPeriod, setTrendPeriod] = useState("monthly");
  const [feeSearch, setFeeSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("ALL");
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState("ALL");

  // Collect Payment modal state
  const [collectTarget, setCollectTarget] = useState(null);
  const [collectForm, setCollectForm] = useState({
    amount: "",
    paymentMethod: "Cash",
    note: "",
  });

  // Add Expense modal state
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: "Fuel",
    vehicleId: "NONE",
    description: "",
    amount: "",
    status: "Paid",
  });

  // Branded Invoice Customizer & CA Export state
  const [invoiceForm, setInvoiceForm] = useState({
    schoolDisplayName: "",
    tagline: "Govt. Authorized Motor Driving School",
    gstin: "",
    panOrRegNo: "",
    address: "",
    phone: "",
    email: "",
    invoicePrefix: "INV",
    gstEnabled: false,
    gstRate: 18,
    taxMode: "INCLUSIVE",
    sacCode: "999293",
    logoDataUrl: "",
    signatureDataUrl: "",
    termsNote: "Fees once paid are non-refundable. This is a computer-generated receipt.",
  });

  const [caPreset, setCaPreset] = useState("this_month");
  const [caCustomRange, setCaCustomRange] = useState({
    startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
  });

  const { data: financeData, isLoading } = useQuery({
    queryKey: ["finance-overview"],
    queryFn: async () => {
      const res = await fetchApi("/finance/overview");
      const json = await res.json();
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to load financial dashboard");
      }
      return json.data;
    },
  });

  const collectPaymentMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await fetchApi("/finance/collect-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to collect payment");
      }
      return json;
    },
    onSuccess: (res) => {
      toast.success(res.message || "Payment collected!");
      setCollectTarget(null);
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
      queryClient.invalidateQueries({ queryKey: ["students"] });
    },
    onError: (err) => toast.error(err.message || "Payment collection failed"),
  });

  const addExpenseMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await fetchApi("/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to add expense");
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Expense recorded!");
      setIsExpenseModalOpen(false);
      setExpenseForm({
        date: new Date().toISOString().slice(0, 10),
        category: "Fuel",
        vehicleId: "NONE",
        description: "",
        amount: "",
        status: "Paid",
      });
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
    },
    onError: (err) => toast.error(err.message || "Failed to record expense"),
  });

  const toggleExpenseStatusMutation = useMutation({
    mutationFn: async ({ id, status }) => {
      const res = await fetchApi(`/finance/expenses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to update expense");
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Expense status updated");
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
    },
    onError: (err) => toast.error(err.message || "Failed to update expense"),
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: async (id) => {
      const res = await fetchApi(`/finance/expenses/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to delete expense");
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Expense deleted");
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
    },
    onError: (err) => toast.error(err.message || "Failed to delete expense"),
  });

  const resolvedCaPeriod = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const fmt = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;

    if (caPreset === "this_month") {
      return {
        startDate: fmt(new Date(y, m, 1)),
        endDate: fmt(new Date(y, m + 1, 0)),
      };
    }
    if (caPreset === "last_month") {
      return {
        startDate: fmt(new Date(y, m - 1, 1)),
        endDate: fmt(new Date(y, m, 0)),
      };
    }
    if (caPreset === "this_fy") {
      const fyStartYear = m >= 3 ? y : y - 1;
      return {
        startDate: `${fyStartYear}-04-01`,
        endDate: `${fyStartYear + 1}-03-31`,
      };
    }
    if (caPreset === "last_fy") {
      const fyStartYear = (m >= 3 ? y : y - 1) - 1;
      return {
        startDate: `${fyStartYear}-04-01`,
        endDate: `${fyStartYear + 1}-03-31`,
      };
    }
    if (caPreset === "all") {
      return { startDate: "", endDate: "" };
    }
    return caCustomRange;
  }, [caPreset, caCustomRange]);

  const { data: caBundle, isLoading: isCaLoading } = useQuery({
    queryKey: ["finance-ca-export", resolvedCaPeriod.startDate, resolvedCaPeriod.endDate],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (resolvedCaPeriod.startDate) params.set("startDate", resolvedCaPeriod.startDate);
      if (resolvedCaPeriod.endDate) params.set("endDate", resolvedCaPeriod.endDate);
      const qs = params.toString();
      const res = await fetchApi(`/finance/ca-export${qs ? `?${qs}` : ""}`);
      const json = await res.json();
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to load CA export bundle");
      }
      return json.data;
    },
    enabled: activeSubTab === "invoices",
  });

  useEffect(() => {
    if (financeData?.invoiceSettings) {
      setInvoiceForm((prev) => ({
        ...prev,
        ...financeData.invoiceSettings,
      }));
    }
  }, [financeData?.invoiceSettings]);

  const saveInvoiceSettingsMutation = useMutation({
    mutationFn: async (payload) => {
      const res = await fetchApi("/finance/invoice-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to save invoice settings");
      }
      return json;
    },
    onSuccess: (res) => {
      toast.success(res.message || "Invoice branding & GST settings saved!");
      queryClient.invalidateQueries({ queryKey: ["finance-overview"] });
      queryClient.invalidateQueries({ queryKey: ["finance-ca-export"] });
    },
    onError: (err) => toast.error(err.message || "Failed to save invoice settings"),
  });

  const handleUploadBrandingImage = (file, fieldKey) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload a PNG or JPG image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = fieldKey === "logoDataUrl" ? 260 : 340;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL("image/png");
        setInvoiceForm((prev) => ({ ...prev, [fieldKey]: compressed }));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };

  const summary = financeData?.summary || {
    daily: { revenue: 0, expenses: 0, netProfit: 0, paymentCount: 0 },
    weekly: { revenue: 0, previousRevenue: 0, expenses: 0, netProfit: 0, paymentCount: 0 },
    monthly: { revenue: 0, previousRevenue: 0, expenses: 0, netProfit: 0, paymentCount: 0 },
    overall: {
      totalRevenue: 0,
      totalExpenses: 0,
      pendingExpenses: 0,
      netProfit: 0,
      profitMargin: 0,
      collectionRate: 0,
      outstandingFees: 0,
      outstandingCount: 0,
      overdueCount: 0,
    },
  };

  const trendSeries = useMemo(() => {
    const trends = financeData?.trends || {};
    return trends[trendPeriod] || [];
  }, [financeData, trendPeriod]);

  const maxTrendValue = useMemo(() => {
    const max = Math.max(
      ...trendSeries.map((pt) => Math.max(Number(pt.revenue || 0), Number(pt.expenses || 0))),
      1
    );
    return max;
  }, [trendSeries]);

  const filteredOutstanding = useMemo(() => {
    const list = financeData?.outstandingStudents || [];
    const q = feeSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.mobile || "").includes(q) ||
        String(s.packageName || "").toLowerCase().includes(q)
    );
  }, [financeData, feeSearch]);

  const filteredHistory = useMemo(() => {
    const list = financeData?.collectionHistory || [];
    const q = historySearch.trim().toLowerCase();
    return list.filter((p) => {
      if (methodFilter !== "ALL" && p.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        p.studentName.toLowerCase().includes(q) ||
        String(p.studentMobile || "").includes(q) ||
        String(p.note || "").toLowerCase().includes(q)
      );
    });
  }, [financeData, historySearch, methodFilter]);

  const filteredExpenses = useMemo(() => {
    const list = financeData?.expenses || [];
    if (expenseCategoryFilter === "ALL") return list;
    return list.filter((e) => e.category === expenseCategoryFilter);
  }, [financeData, expenseCategoryFilter]);

  const openCollectModal = (studentRow) => {
    setCollectTarget(studentRow);
    setCollectForm({
      amount: String(studentRow.remainingAmount || ""),
      paymentMethod: "Cash",
      note: "",
    });
  };

  const handleExportCsv = () => {
    const rows = [
      ["Type", "Date", "Party / Category", "Details", "Method / Status", "Amount (INR)"],
      ...(financeData?.collectionHistory || []).map((p) => [
        "Revenue",
        formatShortDate(p.collectedAt),
        p.studentName,
        p.packageName || p.note || "Student Fee",
        p.paymentMethod,
        p.amount,
      ]),
      ...(financeData?.expenses || []).map((e) => [
        "Expense",
        e.date,
        e.category,
        e.description,
        e.status,
        -Math.abs(Number(e.amount || 0)),
      ]),
    ];

    const csv = rows
      .map((r) =>
        r.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Financial CSV exported!");
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(193, 85, 44);
    doc.text("Financial Management Report", 14, 20);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, 14, 27);

    autoTable(doc, {
      startY: 34,
      head: [["Metric", "Revenue", "Expenses", "Net Profit"]],
      body: [
        [
          "Today (Daily)",
          formatINR(summary.daily.revenue),
          formatINR(summary.daily.expenses),
          formatINR(summary.daily.netProfit),
        ],
        [
          "This Week",
          formatINR(summary.weekly.revenue),
          formatINR(summary.weekly.expenses),
          formatINR(summary.weekly.netProfit),
        ],
        [
          "This Month",
          formatINR(summary.monthly.revenue),
          formatINR(summary.monthly.expenses),
          formatINR(summary.monthly.netProfit),
        ],
        [
          "Overall Total",
          formatINR(summary.overall.totalRevenue),
          formatINR(summary.overall.totalExpenses),
          formatINR(summary.overall.netProfit),
        ],
      ],
      headStyles: { fillColor: [193, 85, 44] },
    });

    const afterSummaryY = (doc.lastAutoTable?.finalY || 70) + 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(30, 34, 45);
    doc.text(
      `Outstanding Student Fees: ${formatINR(summary.overall.outstandingFees)} (${summary.overall.outstandingCount} students)`,
      14,
      afterSummaryY
    );

    autoTable(doc, {
      startY: afterSummaryY + 6,
      head: [["Date", "Student", "Method", "Note", "Amount"]],
      body: (financeData?.collectionHistory || []).slice(0, 25).map((p) => [
        formatShortDate(p.collectedAt),
        p.studentName,
        p.paymentMethod,
        p.note || "Fee payment",
        formatINR(p.amount),
      ]),
      headStyles: { fillColor: [30, 34, 45] },
    });

    doc.save(`financial-summary-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast.success("Financial PDF report downloaded!");
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-gray-500">
        {t("Loading financial dashboard...")}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header Actions */}
      <div className="bg-white dark:bg-[#1e222d] p-4 sm:p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[#c1552c]/10 text-[#c1552c] flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </span>
            <span>{t("Financial Management & Revenue")}</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-1">
            {t("Track daily, weekly, and monthly revenue, expenses, net profit, pending fees, and collection history.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 dark:border-[#3a3d45] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{t("Export CSV")}</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 dark:border-[#3a3d45] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t("Export PDF")}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsExpenseModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("Add Expense")}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-[#8a8d96]">
            <span>{t("Daily Revenue")}</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de] mt-1.5">
            {formatINR(summary.daily.revenue)}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-[#8a8d96] mt-1">
            {summary.daily.paymentCount} payment(s) · Net {formatINR(summary.daily.netProfit)}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-[#8a8d96]">
            <span>{t("Weekly Revenue")}</span>
            <TrendingUp className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de] mt-1.5">
            {formatINR(summary.weekly.revenue)}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-[#8a8d96] mt-1">
            Prev week: {formatINR(summary.weekly.previousRevenue)} · Net {formatINR(summary.weekly.netProfit)}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-[#8a8d96]">
            <span>{t("Monthly Revenue")}</span>
            <Wallet className="w-4 h-4 text-[#c1552c]" />
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de] mt-1.5">
            {formatINR(summary.monthly.revenue)}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-[#8a8d96] mt-1">
            Prev month: {formatINR(summary.monthly.previousRevenue)} · Net {formatINR(summary.monthly.netProfit)}
          </p>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-[#8a8d96]">
            <span>{t("Total Expenses & Net Profit")}</span>
            {summary.overall.netProfit >= 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-500" />
            )}
          </div>
          <p
            className={`text-2xl font-bold mt-1.5 ${
              summary.overall.netProfit >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatINR(summary.overall.netProfit)}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-[#8a8d96] mt-1">
            Expenses: {formatINR(summary.overall.totalExpenses)} ({summary.overall.profitMargin}% margin)
          </p>
        </div>

        <div
          onClick={() => setActiveSubTab("outstanding")}
          className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] hover:border-[#c1552c]/50 shadow-sm cursor-pointer transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-[#8a8d96]">
            <span>{t("Outstanding Student Fees")}</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1.5">
            {formatINR(summary.overall.outstandingFees)}
          </p>
          <p className="text-[11px] text-gray-500 dark:text-[#8a8d96] mt-1">
            {summary.overall.outstandingCount} student(s) · {summary.overall.overdueCount} overdue
          </p>
        </div>
      </div>

      {/* Sub-navigation Pills */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#1e222d] p-2 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs">
        {[
          { id: "analytics", label: "Revenue & Profit" },
          {
            id: "outstanding",
            label: `Outstanding Fees (${summary.overall.outstandingCount})`,
          },
          {
            id: "history",
            label: `Collection History (${(financeData?.collectionHistory || []).length})`,
          },
          {
            id: "expenses",
            label: `Expenses (${(financeData?.expenses || []).length})`,
          },
          {
            id: "invoices",
            label: "Invoices & CA Export",
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === tab.id
                ? "bg-[#c1552c] text-white shadow-xs"
                : "text-gray-600 dark:text-[#8a8d96] hover:bg-gray-100 dark:hover:bg-[#232734]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* View 1: Revenue & Profit Analytics */}
      {activeSubTab === "analytics" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Revenue vs Expenses Bar Chart */}
          <div className="lg:col-span-2 bg-white dark:bg-[#1e222d] p-5 sm:p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-[#f2e9de]">
                  {t("Revenue vs Expenses Trend")}
                </h3>
                <p className="text-xs text-gray-500 dark:text-[#8a8d96]">
                  {trendPeriod === "daily"
                    ? "Last 14 days"
                    : trendPeriod === "weekly"
                    ? "Last 8 weeks"
                    : "Last 6 months"}
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] p-0.5">
                {[
                  { id: "daily", label: "Daily" },
                  { id: "weekly", label: "Weekly" },
                  { id: "monthly", label: "Monthly" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTrendPeriod(opt.id)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      trendPeriod === opt.id
                        ? "bg-white dark:bg-[#1e222d] text-[#c1552c] shadow-xs"
                        : "text-gray-600 dark:text-[#8a8d96]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs mb-4">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                {t("Revenue")}
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/80" />
                {t("Expenses")}
              </span>
            </div>

            <div className="h-60 flex items-end gap-2 sm:gap-3 pt-6 pb-2 border-b border-gray-100 dark:border-[#2c3242]">
              {trendSeries.map((pt) => {
                const revPct = Math.round((Number(pt.revenue || 0) / maxTrendValue) * 100);
                const expPct = Math.round((Number(pt.expenses || 0) / maxTrendValue) * 100);
                return (
                  <div
                    key={pt.key}
                    className="flex-1 h-full flex flex-col justify-end items-center group relative"
                  >
                    <div className="hidden group-hover:flex flex-col items-center absolute -top-2 z-20 px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-[10px] whitespace-nowrap shadow-lg pointer-events-none">
                      <span className="font-bold">{pt.label}</span>
                      <span>Rev: {formatINR(pt.revenue)}</span>
                      <span>Exp: {formatINR(pt.expenses)}</span>
                      <span>Net: {formatINR(pt.netProfit)}</span>
                    </div>
                    <div className="w-full h-full flex items-end justify-center gap-1 px-0.5">
                      <div
                        className="w-1/2 max-w-[18px] bg-emerald-500 hover:bg-emerald-600 rounded-t transition-all duration-300"
                        style={{ height: `${Math.max(revPct, pt.revenue > 0 ? 4 : 1)}%` }}
                      />
                      <div
                        className="w-1/2 max-w-[18px] bg-rose-500/80 hover:bg-rose-600 rounded-t transition-all duration-300"
                        style={{ height: `${Math.max(expPct, pt.expenses > 0 ? 4 : 1)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-gray-500 dark:text-[#8a8d96] mt-1.5 truncate max-w-full">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Breakdown Panel */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de]">
                {t("Expense Breakdown")}
              </h3>
              {(financeData?.expenseBreakdown || []).length === 0 ? (
                <p className="text-xs text-gray-500">No expenses recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {financeData.expenseBreakdown.map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-gray-700 dark:text-[#cfd3da]">
                          {item.category}
                        </span>
                        <span className="font-bold text-gray-900 dark:text-[#f2e9de]">
                          {formatINR(item.amount)} ({item.percentage}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-gray-100 dark:bg-[#2c3242] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#c1552c] rounded-full"
                          style={{ width: `${Math.min(item.percentage, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#c1552c]" />
                <span>{t("Collections by Payment Method")}</span>
              </h3>
              {(financeData?.paymentMethodBreakdown || []).length === 0 ? (
                <p className="text-xs text-gray-500">No fee collections yet.</p>
              ) : (
                <div className="space-y-2">
                  {financeData.paymentMethodBreakdown.map((m) => (
                    <div
                      key={m.method}
                      className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-gray-50 dark:bg-[#171a22] border border-gray-100 dark:border-[#2c3242]"
                    >
                      <span className="font-semibold text-gray-700 dark:text-[#cfd3da]">
                        {m.method}
                      </span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatINR(m.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* View 2: Outstanding Student Fees */}
      {activeSubTab === "outstanding" && (
        <div className="bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-[#2c3242] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={feeSearch}
                onChange={(e) => setFeeSearch(e.target.value)}
                placeholder={t("Search student or mobile...")}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
              />
            </div>
            <div className="text-xs font-semibold text-gray-600 dark:text-[#cfd3da]">
              Total Due:{" "}
              <span className="text-amber-600 dark:text-amber-400 font-bold">
                {formatINR(summary.overall.outstandingFees)}
              </span>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/50 dark:bg-[#171a22]/50">
                <TableHead>{t("Student")}</TableHead>
                <TableHead>{t("Course")}</TableHead>
                <TableHead>{t("Total / Paid")}</TableHead>
                <TableHead>{t("Remaining Due")}</TableHead>
                <TableHead>{t("Reminder Status")}</TableHead>
                <TableHead className="text-right">{t("Action")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredOutstanding.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-gray-500">
                    All student fees are settled!
                  </TableCell>
                </TableRow>
              ) : (
                filteredOutstanding.map((st) => (
                  <TableRow key={st.id}>
                    <TableCell>
                      <div className="font-semibold text-gray-900 dark:text-[#f2e9de]">
                        {st.name}
                      </div>
                      <div className="text-xs text-gray-500">{st.mobile}</div>
                    </TableCell>
                    <TableCell className="text-sm text-gray-700 dark:text-[#cfd3da]">
                      {st.packageName}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="text-gray-500">Total: {formatINR(st.totalAmount)}</div>
                      <div className="text-emerald-600 font-semibold">
                        Paid: {formatINR(st.amountPaid)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {formatINR(st.remainingAmount)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {st.isOverdue ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60">
                          <Clock className="w-3 h-3" />
                          Overdue ({formatShortDate(st.reminderDate)})
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60">
                          Due {st.reminderDate ? formatShortDate(st.reminderDate) : "Pending"}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={() => openCollectModal(st)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>{t("Collect Payment")}</span>
                      </button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* View 3: Payment Collection History */}
      {activeSubTab === "history" && (
        <div className="bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-[#2c3242] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={t("Search student, mobile, or note...")}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
              />
            </div>

            <div className="w-full sm:w-44">
              <Select value={methodFilter} onValueChange={setMethodFilter}>
                <SelectTrigger className="bg-gray-50 dark:bg-[#171a22]">
                  <SelectValue placeholder="All Methods" />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-[#1e222d]">
                  <SelectItem value="ALL">All Methods</SelectItem>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/50 dark:bg-[#171a22]/50">
                <TableHead>{t("Invoice #")}</TableHead>
                <TableHead>{t("Collected At")}</TableHead>
                <TableHead>{t("Student")}</TableHead>
                <TableHead>{t("Package")}</TableHead>
                <TableHead>{t("Method")}</TableHead>
                <TableHead>{t("Note")}</TableHead>
                <TableHead className="text-right">{t("Amount")}</TableHead>
                <TableHead className="text-right">{t("Invoice")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredHistory.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-gray-500">
                    No payment collections recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                filteredHistory.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs font-mono font-semibold text-[#c1552c] whitespace-nowrap">
                      {p.invoiceNumber || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-gray-600 dark:text-[#cfd3da] whitespace-nowrap">
                      {formatDateTime(p.collectedAt)}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-gray-900 dark:text-[#f2e9de]">
                        {p.studentName}
                      </div>
                      {p.studentMobile && (
                        <div className="text-xs text-gray-500">{p.studentMobile}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-gray-600 dark:text-[#cfd3da]">
                      {p.packageName || "Course"}
                    </TableCell>
                    <TableCell>
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22]">
                        {p.paymentMethod}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-gray-500 max-w-[200px] truncate">
                      {p.note || "—"}
                    </TableCell>
                    <TableCell className="text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatINR(p.amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={() =>
                          downloadBrandedInvoicePdf(p, financeData?.invoiceSettings || invoiceForm)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-gray-200 dark:border-[#3a3d45] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] cursor-pointer"
                        title="Download Branded Invoice PDF"
                      >
                        <Download className="w-3.5 h-3.5 text-[#c1552c]" />
                        <span>{t("PDF")}</span>
                      </button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* View 4: School & Vehicle Expenses */}
      {activeSubTab === "expenses" && (
        <div className="bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-200 dark:border-[#2c3242] flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:w-52">
              <Select value={expenseCategoryFilter} onValueChange={setExpenseCategoryFilter}>
                <SelectTrigger className="bg-gray-50 dark:bg-[#171a22]">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-[#1e222d]">
                  <SelectItem value="ALL">All Categories</SelectItem>
                  {EXPENSE_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("Add Expense")}</span>
            </button>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="bg-gray-50/50 dark:bg-[#171a22]/50">
                <TableHead>{t("Date")}</TableHead>
                <TableHead>{t("Category")}</TableHead>
                <TableHead>{t("Vehicle")}</TableHead>
                <TableHead>{t("Description")}</TableHead>
                <TableHead>{t("Status")}</TableHead>
                <TableHead>{t("Amount")}</TableHead>
                <TableHead className="text-right">{t("Actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExpenses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-gray-500">
                    No operational expenses recorded yet. Click "+ Add Expense" to log fuel, repairs, or rent.
                  </TableCell>
                </TableRow>
              ) : (
                filteredExpenses.map((exp) => (
                  <TableRow key={exp.id}>
                    <TableCell className="text-xs whitespace-nowrap">{exp.date}</TableCell>
                    <TableCell>
                      <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-gray-100 dark:bg-[#232734] text-gray-800 dark:text-[#f2e9de]">
                        {exp.category}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-gray-600 dark:text-[#cfd3da]">
                      {exp.vehicleName || "General"}
                    </TableCell>
                    <TableCell className="text-sm">{exp.description}</TableCell>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() =>
                          toggleExpenseStatusMutation.mutate({
                            id: exp.id,
                            status: exp.status === "Paid" ? "Pending" : "Paid",
                          })
                        }
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border cursor-pointer ${
                          exp.status === "Paid"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                        }`}
                      >
                        {exp.status}
                      </button>
                    </TableCell>
                    <TableCell className="font-bold text-rose-600 dark:text-rose-400">
                      {formatINR(exp.amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={() => deleteExpenseMutation.mutate(exp.id)}
                        className="p-1.5 rounded-md text-gray-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        title="Delete expense"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {/* View 5: Branded Tax/Fee Invoices & 1-Click CA Export Bundle */}
      {activeSubTab === "invoices" && (
        <div className="space-y-6">
          {/* 5A. Branded Invoice Customizer + Live Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-white dark:bg-[#1e222d] p-5 sm:p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-[#2c3242]">
                <div>
                  <h3 className="text-base font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#c1552c]" />
                    <span>{t("Branded Tax / Fee Invoice Customizer")}</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-0.5">
                    {t("Customize school header, optional GSTIN / CGST-SGST calculation, logo, and authorized stamp.")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadBrandedInvoicePdf(
                        (financeData?.collectionHistory || [])[0] || {
                          invoiceNumber: `${invoiceForm.invoicePrefix || "INV"}-${new Date().getFullYear()}-0001`,
                          studentName: "Sample Student",
                          studentMobile: "9876543210",
                          packageName: "Standard 4-Wheeler Training",
                          paymentMethod: "UPI",
                          amount: 5000,
                          studentPaidTotal: 5000,
                          studentRemainingDue: 0,
                          collectedAt: new Date().toISOString(),
                          gstBreakup: (() => {
                            const amt = 5000;
                            if (!invoiceForm.gstEnabled || Number(invoiceForm.gstRate) <= 0) {
                              return {
                                taxableAmount: amt,
                                cgstRate: 0,
                                sgstRate: 0,
                                cgstAmount: 0,
                                sgstAmount: 0,
                                totalTax: 0,
                                grossAmount: amt,
                              };
                            }
                            const rate = Number(invoiceForm.gstRate || 18);
                            const taxable =
                              invoiceForm.taxMode === "EXCLUSIVE"
                                ? amt
                                : Math.round((amt / (1 + rate / 100)) * 100) / 100;
                            const tax =
                              invoiceForm.taxMode === "EXCLUSIVE"
                                ? Math.round(((taxable * rate) / 100) * 100) / 100
                                : Math.round((amt - taxable) * 100) / 100;
                            return {
                              taxableAmount: taxable,
                              cgstRate: rate / 2,
                              sgstRate: rate / 2,
                              cgstAmount: Math.round((tax / 2) * 100) / 100,
                              sgstAmount: Math.round((tax - Math.round((tax / 2) * 100) / 100) * 100) / 100,
                              totalTax: tax,
                              grossAmount: invoiceForm.taxMode === "EXCLUSIVE" ? taxable + tax : amt,
                            };
                          })(),
                        },
                        invoiceForm
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 dark:border-[#3a3d45] text-gray-700 dark:text-[#cfd3da] hover:bg-gray-50 dark:hover:bg-[#232734] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t("Sample Invoice PDF")}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saveInvoiceSettingsMutation.isPending}
                    onClick={() => saveInvoiceSettingsMutation.mutate(invoiceForm)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                      {saveInvoiceSettingsMutation.isPending ? t("Saving...") : t("Save Branding")}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    School Display Name
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.schoolDisplayName}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, schoolDisplayName: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    Header Subtitle / License Tagline
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.tagline}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, tagline: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    Invoice Number Prefix
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={invoiceForm.invoicePrefix}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({
                        ...prev,
                        invoicePrefix: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="INV"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    PAN / Motor School Reg. No.
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.panOrRegNo}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({
                        ...prev,
                        panOrRegNo: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="e.g. RTO-MH12-0042"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.phone}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={invoiceForm.email}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, email: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    Office / Branch Address
                  </label>
                  <input
                    type="text"
                    value={invoiceForm.address}
                    onChange={(e) =>
                      setInvoiceForm((prev) => ({ ...prev, address: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>
              </div>

              {/* GST Configuration Box */}
              <div className="p-4 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-gray-900 dark:text-[#f2e9de]">
                      {t("GST Tax Invoice Mode")}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {t("Enable to print TAX INVOICE with GSTIN, SAC code, and CGST + SGST split.")}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-800 dark:text-[#f2e9de]">
                    <input
                      type="checkbox"
                      checked={Boolean(invoiceForm.gstEnabled)}
                      onChange={(e) =>
                        setInvoiceForm((prev) => ({ ...prev, gstEnabled: e.target.checked }))
                      }
                      className="rounded border-gray-300 text-[#c1552c] focus:ring-[#c1552c]"
                    />
                    <span>{invoiceForm.gstEnabled ? "GST Enabled" : "Non-GST Receipt"}</span>
                  </label>
                </div>

                {invoiceForm.gstEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-200 dark:border-[#2c3242]">
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-semibold text-gray-600 dark:text-[#cfd3da]">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        value={invoiceForm.gstin}
                        onChange={(e) =>
                          setInvoiceForm((prev) => ({
                            ...prev,
                            gstin: e.target.value.toUpperCase(),
                          }))
                        }
                        placeholder="27ABCDE1234F1Z5"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] text-gray-900 dark:text-[#f2e9de]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-gray-600 dark:text-[#cfd3da]">
                        GST Rate (%)
                      </label>
                      <select
                        value={String(invoiceForm.gstRate)}
                        onChange={(e) =>
                          setInvoiceForm((prev) => ({ ...prev, gstRate: Number(e.target.value) }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] text-gray-900 dark:text-[#f2e9de]"
                      >
                        {[0, 5, 12, 18].map((r) => (
                          <option key={r} value={String(r)}>
                            {r}% ({r / 2}%+{r / 2}%)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-gray-600 dark:text-[#cfd3da]">
                        Tax Calculation
                      </label>
                      <select
                        value={invoiceForm.taxMode}
                        onChange={(e) =>
                          setInvoiceForm((prev) => ({ ...prev, taxMode: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-white dark:bg-[#1e222d] text-gray-900 dark:text-[#f2e9de]"
                      >
                        <option value="INCLUSIVE">Fee Inclusive</option>
                        <option value="EXCLUSIVE">Add GST Extra</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Logo, Signature & Terms */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3 rounded-xl border border-dashed border-gray-300 dark:border-[#3a3d45] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {invoiceForm.logoDataUrl ? (
                      <img
                        src={invoiceForm.logoDataUrl}
                        alt="School logo"
                        className="w-11 h-11 object-contain rounded-lg bg-gray-50 p-1 border border-gray-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-gray-100 dark:bg-[#171a22] flex items-center justify-center text-gray-400">
                        <Upload className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-800 dark:text-[#f2e9de]">
                        School Logo
                      </p>
                      <label className="text-[11px] text-[#c1552c] font-semibold cursor-pointer hover:underline">
                        Upload PNG/JPG
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadBrandingImage(e.target.files?.[0], "logoDataUrl")}
                        />
                      </label>
                    </div>
                  </div>
                  {invoiceForm.logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setInvoiceForm((prev) => ({ ...prev, logoDataUrl: "" }))}
                      className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-xl border border-dashed border-gray-300 dark:border-[#3a3d45] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {invoiceForm.signatureDataUrl ? (
                      <img
                        src={invoiceForm.signatureDataUrl}
                        alt="Stamp / Signature"
                        className="w-16 h-11 object-contain rounded-lg bg-gray-50 p-1 border border-gray-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-gray-100 dark:bg-[#171a22] flex items-center justify-center text-gray-400">
                        <Stamp className="w-4 h-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-gray-800 dark:text-[#f2e9de]">
                        Stamp / Signature
                      </p>
                      <label className="text-[11px] text-[#c1552c] font-semibold cursor-pointer hover:underline">
                        Upload PNG/JPG
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            handleUploadBrandingImage(e.target.files?.[0], "signatureDataUrl")
                          }
                        />
                      </label>
                    </div>
                  </div>
                  {invoiceForm.signatureDataUrl && (
                    <button
                      type="button"
                      onClick={() => setInvoiceForm((prev) => ({ ...prev, signatureDataUrl: "" }))}
                      className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Footer Terms / Note
                </label>
                <input
                  type="text"
                  value={invoiceForm.termsNote}
                  onChange={(e) =>
                    setInvoiceForm((prev) => ({ ...prev, termsNote: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                />
              </div>
            </div>

            {/* Live Invoice Mini-Preview */}
            <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    {t("Live Invoice Preview")}
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-orange-50 text-[#c1552c] dark:bg-orange-950/30 font-bold">
                    {invoiceForm.invoicePrefix || "INV"}-{new Date().getFullYear()}-0001
                  </span>
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-[#2c3242] overflow-hidden text-xs">
                  <div className="bg-[#1e222d] text-white p-3.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {invoiceForm.logoDataUrl && (
                        <img
                          src={invoiceForm.logoDataUrl}
                          alt="Logo preview"
                          className="w-8 h-8 rounded bg-white p-0.5 object-contain shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold truncate">
                          {invoiceForm.schoolDisplayName || "Driving School"}
                        </p>
                        <p className="text-[10px] text-gray-300 truncate">
                          {invoiceForm.tagline || "Motor Training School"}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-black tracking-wide text-amber-300 shrink-0">
                      {invoiceForm.gstEnabled ? "TAX INVOICE" : "FEE RECEIPT"}
                    </span>
                  </div>

                  <div className="p-3.5 space-y-2.5 bg-white dark:bg-[#171a22]">
                    {(invoiceForm.gstin || invoiceForm.panOrRegNo) && (
                      <div className="text-[10px] text-gray-500 flex flex-wrap gap-2 pb-2 border-b border-gray-100 dark:border-[#2c3242]">
                        {invoiceForm.gstin && <span>GSTIN: {invoiceForm.gstin}</span>}
                        {invoiceForm.panOrRegNo && <span>Reg: {invoiceForm.panOrRegNo}</span>}
                      </div>
                    )}

                    <div className="flex justify-between text-[11px]">
                      <span className="text-gray-500">Course Fee (₹5,000)</span>
                      <span className="font-semibold text-gray-900 dark:text-white">₹5,000</span>
                    </div>

                    {invoiceForm.gstEnabled && (
                      <div className="text-[11px] text-gray-500 space-y-1 pt-1 border-t border-dashed border-gray-200 dark:border-[#2c3242]">
                        {(() => {
                          const r = Number(invoiceForm.gstRate || 18);
                          const taxable =
                            invoiceForm.taxMode === "EXCLUSIVE"
                              ? 5000
                              : Math.round((5000 / (1 + r / 100)) * 100) / 100;
                          const tax =
                            invoiceForm.taxMode === "EXCLUSIVE"
                              ? Math.round(((5000 * r) / 100) * 100) / 100
                              : Math.round((5000 - taxable) * 100) / 100;
                          return (
                            <>
                              <div className="flex justify-between">
                                <span>Taxable Value</span>
                                <span>{formatINR(taxable)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span>CGST + SGST ({r}%)</span>
                                <span>{formatINR(tax)}</span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}

                    <div className="pt-2 border-t border-gray-200 dark:border-[#2c3242] flex items-end justify-between">
                      <span className="text-[10px] text-gray-400 max-w-[140px] line-clamp-2">
                        {invoiceForm.termsNote}
                      </span>
                      {invoiceForm.signatureDataUrl ? (
                        <img
                          src={invoiceForm.signatureDataUrl}
                          alt="Sign"
                          className="h-8 object-contain"
                        />
                      ) : (
                        <span className="text-[10px] font-semibold text-gray-400">
                          Auth. Signatory
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-gray-500 mt-4">
                Tip: Every row in <strong>Collection History</strong> now has a direct{" "}
                <strong>PDF</strong> download button using this template!
              </p>
            </div>
          </div>

          {/* 5B. 1-Click Accountant (CA) Export Bundle */}
          <div className="bg-white dark:bg-[#1e222d] p-5 sm:p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-[#f2e9de] flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-emerald-600" />
                  <span>{t("1-Click Accountant (CA) Export Bundle")}</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-0.5">
                  {t("Export GST sales register, operational & payroll expenses, P&L summary, and outstanding student dues for your CA.")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isCaLoading || !caBundle}
                  onClick={() => {
                    downloadCaCsvBundle(caBundle);
                    toast.success("Accountant CSV Ledger Bundle downloaded!");
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{t("Download CA Excel / CSV Bundle")}</span>
                </button>
                <button
                  type="button"
                  disabled={isCaLoading || !caBundle}
                  onClick={() => {
                    downloadCaPdfBundle(caBundle);
                    toast.success("Accountant PDF Audit Report downloaded!");
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1e222d] hover:bg-[#2b3140] dark:bg-[#c1552c] dark:hover:bg-[#a64724] text-white shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t("Download CA Audit PDF")}</span>
                </button>
              </div>
            </div>

            {/* Period Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: "this_month", label: "This Month" },
                { id: "last_month", label: "Last Month" },
                { id: "this_fy", label: "Current FY (Apr–Mar)" },
                { id: "last_fy", label: "Previous FY" },
                { id: "all", label: "All Time" },
                { id: "custom", label: "Custom Range" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCaPreset(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    caPreset === p.id
                      ? "bg-[#c1552c] text-white border-[#c1552c]"
                      : "bg-gray-50 dark:bg-[#171a22] text-gray-600 dark:text-[#cfd3da] border-gray-200 dark:border-[#3a3d45]"
                  }`}
                >
                  {p.label}
                </button>
              ))}

              {caPreset === "custom" && (
                <div className="flex items-center gap-2 ml-1">
                  <input
                    type="date"
                    value={caCustomRange.startDate}
                    onChange={(e) =>
                      setCaCustomRange((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                    className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                  <span className="text-xs text-gray-400">to</span>
                  <input
                    type="date"
                    value={caCustomRange.endDate}
                    onChange={(e) =>
                      setCaCustomRange((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                    className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                  />
                </div>
              )}
            </div>

            {/* CA Bundle Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 font-semibold">Invoices Issued</p>
                <p className="text-lg font-black text-gray-900 dark:text-white mt-0.5">
                  {caBundle?.summary?.invoiceCount || 0}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 font-semibold">Taxable Revenue</p>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatINR(caBundle?.summary?.taxableRevenue || 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 font-semibold">GST (CGST+SGST)</p>
                <p className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {formatINR(caBundle?.summary?.totalGstCollected || 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 font-semibold">Expenses + Payroll</p>
                <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5">
                  {formatINR(caBundle?.summary?.totalExpenses || 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 font-semibold">Period Net Profit</p>
                <p
                  className={`text-lg font-black mt-0.5 ${
                    (caBundle?.summary?.netProfit || 0) >= 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {formatINR(caBundle?.summary?.netProfit || 0)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-200 dark:border-[#2c3242]">
                <p className="text-[11px] text-gray-500 font-semibold">Pending Dues</p>
                <p className="text-lg font-black text-amber-600 dark:text-amber-400 mt-0.5">
                  {formatINR(caBundle?.summary?.outstandingDues || 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Collect Payment Modal */}
      <Dialog open={Boolean(collectTarget)} onOpenChange={(open) => !open && setCollectTarget(null)}>
        <DialogContent className="sm:max-w-md bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242]">
          <DialogHeader>
            <DialogTitle className="text-gray-900 dark:text-[#f2e9de]">
              {t("Collect Fee Payment")} — {collectTarget?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg p-3 text-amber-800 dark:text-amber-300">
              Remaining balance: <strong>{formatINR(collectTarget?.remainingAmount)}</strong>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                Amount to Collect (₹)
              </label>
              <input
                type="number"
                min={1}
                max={collectTarget?.remainingAmount || undefined}
                value={collectForm.amount}
                onChange={(e) => setCollectForm((prev) => ({ ...prev, amount: e.target.value }))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                Payment Method
              </label>
              <Select
                value={collectForm.paymentMethod}
                onValueChange={(val) =>
                  setCollectForm((prev) => ({ ...prev, paymentMethod: val }))
                }
              >
                <SelectTrigger className="w-full bg-gray-50 dark:bg-[#171a22]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-[#1e222d]">
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                Note (Optional)
              </label>
              <input
                type="text"
                value={collectForm.note}
                onChange={(e) => setCollectForm((prev) => ({ ...prev, note: e.target.value }))}
                placeholder="e.g. Second installment via UPI"
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
              />
            </div>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setCollectTarget(null)}
              className="px-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={collectPaymentMutation.isPending}
              onClick={() =>
                collectPaymentMutation.mutate({
                  studentId: collectTarget?.id,
                  amount: Number(collectForm.amount),
                  paymentMethod: collectForm.paymentMethod,
                  note: collectForm.note,
                })
              }
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white disabled:opacity-50 cursor-pointer"
            >
              {collectPaymentMutation.isPending ? "Recording..." : "Record Payment"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Expense Modal */}
      <Dialog open={isExpenseModalOpen} onOpenChange={setIsExpenseModalOpen}>
        <DialogContent className="sm:max-w-md bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242]">
          <DialogHeader>
            <DialogTitle className="text-gray-900 dark:text-[#f2e9de]">
              {t("Record School / Vehicle Expense")}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Date
                </label>
                <input
                  type="date"
                  value={expenseForm.date}
                  onChange={(e) => setExpenseForm((prev) => ({ ...prev, date: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Category
                </label>
                <Select
                  value={expenseForm.category}
                  onValueChange={(val) =>
                    setExpenseForm((prev) => ({ ...prev, category: val }))
                  }
                >
                  <SelectTrigger className="w-full bg-gray-50 dark:bg-[#171a22]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white dark:bg-[#1e222d]">
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                Vehicle (Optional)
              </label>
              <Select
                value={expenseForm.vehicleId}
                onValueChange={(val) =>
                  setExpenseForm((prev) => ({ ...prev, vehicleId: val }))
                }
              >
                <SelectTrigger className="w-full bg-gray-50 dark:bg-[#171a22]">
                  <SelectValue placeholder="General / No vehicle" />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-[#1e222d]">
                  <SelectItem value="NONE">General / School Expense</SelectItem>
                  {(financeData?.cars || []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.car_Number})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                Description
              </label>
              <input
                type="text"
                value={expenseForm.description}
                onChange={(e) =>
                  setExpenseForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="e.g. Petrol refill or monthly office rent"
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  value={expenseForm.amount}
                  onChange={(e) =>
                    setExpenseForm((prev) => ({ ...prev, amount: e.target.value }))
                  }
                  placeholder="1500"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Status
                </label>
                <Select
                  value={expenseForm.status}
                  onValueChange={(val) =>
                    setExpenseForm((prev) => ({ ...prev, status: val }))
                  }
                >
                  <SelectTrigger className="w-full bg-gray-50 dark:bg-[#171a22]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white dark:bg-[#1e222d]">
                    <SelectItem value="Paid">Paid</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-gray-300 dark:border-[#3a3d45] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={addExpenseMutation.isPending}
              onClick={() =>
                addExpenseMutation.mutate({
                  ...expenseForm,
                  vehicleId: expenseForm.vehicleId === "NONE" ? null : expenseForm.vehicleId,
                  amount: Number(expenseForm.amount),
                })
              }
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white disabled:opacity-50 cursor-pointer"
            >
              {addExpenseMutation.isPending ? "Saving..." : "Save Expense"}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
