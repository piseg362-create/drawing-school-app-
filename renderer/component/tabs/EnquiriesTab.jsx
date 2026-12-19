"use client";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  UserPlus,
  PhoneCall,
  CalendarClock,
  CheckCircle2,
  Award,
  Tag,
  Search,
  Plus,
  ExternalLink,
  Trash2,
  Edit3,
  ArrowRightCircle,
  Users,
  IndianRupee,
} from "lucide-react";
import { fetchApi } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STATUS_META = {
  NEW: { label: "New Enquiry", cls: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" },
  FOLLOW_UP: { label: "Follow-Up", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300" },
  TRIAL_BOOKED: { label: "Trial Booked", cls: "bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300" },
  CONVERTED: { label: "Enrolled", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
  DROPPED: { label: "Dropped", cls: "bg-gray-100 text-gray-600 dark:bg-[#252a38] dark:text-[#8a8d96]" },
};

const SOURCES = ["Walk-In", "Phone Call", "WhatsApp", "Referral", "Social / Web"];

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function EnquiriesTab({ onEnrollEnquiry, initialSubTab = "enquiries" } = {}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [subTab, setSubTab] = useState(initialSubTab);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    name: "",
    mobile: "",
    source: "Walk-In",
    interestedPackageId: "",
    preferredBatchTime: "",
    status: "NEW",
    followUpDate: new Date().toISOString().slice(0, 10),
    referredByStudentId: "",
    referredByName: "",
    notes: "",
  });

  const { data: enquiryData = { enquiries: [], counts: {} }, isLoading: loadingEnquiries } = useQuery({
    queryKey: ["crm-enquiries", statusFilter, search],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetchApi(`/crm/enquiries?${qs.toString()}`);
      const json = await res.json();
      return json?.status && json?.data ? json.data : { enquiries: [], counts: {} };
    },
  });

  const {
    data: referralData = { summary: {}, topReferrers: [], records: [], students: [], packages: [] },
    isLoading: loadingReferrals,
  } = useQuery({
    queryKey: ["crm-referrals"],
    queryFn: async () => {
      const res = await fetchApi("/crm/referrals");
      const json = await res.json();
      return json?.status && json?.data
        ? json.data
        : { summary: {}, topReferrers: [], records: [], students: [], packages: [] };
    },
  });

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: "",
      mobile: "",
      source: "Walk-In",
      interestedPackageId: "",
      preferredBatchTime: "",
      status: "NEW",
      followUpDate: new Date().toISOString().slice(0, 10),
      referredByStudentId: "",
      referredByName: "",
      notes: "",
    });
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (enq) => {
    setEditingId(enq.id);
    setForm({
      name: enq.name || "",
      mobile: enq.mobile || "",
      source: enq.source || "Walk-In",
      interestedPackageId: enq.interestedPackageId || "",
      preferredBatchTime: enq.preferredBatchTime || "",
      status: enq.status || "NEW",
      followUpDate: enq.followUpDate || "",
      referredByStudentId: enq.referredByStudentId || "",
      referredByName: enq.referredByName || "",
      notes: enq.notes || "",
    });
    setIsModalOpen(true);
  };

  const saveEnquiryMutation = useMutation({
    mutationFn: async (payload) => {
      const url = editingId ? `/crm/enquiries/${editingId}` : "/crm/enquiries";
      const method = editingId ? "PUT" : "POST";
      const res = await fetchApi(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to save enquiry");
      }
      return json;
    },
    onSuccess: (json) => {
      toast.success(json.message || "Enquiry saved!");
      setIsModalOpen(false);
      resetForm();
      queryClient.invalidateQueries({ queryKey: ["crm-enquiries"] });
    },
    onError: (err) => toast.error(err.message || "Failed to save enquiry"),
  });

  const quickStatusMutation = useMutation({
    mutationFn: async ({ id, status }) => {
      const res = await fetchApi(`/crm/enquiries/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) throw new Error(json?.message || "Failed to update status");
      return json;
    },
    onSuccess: () => {
      toast.success("Status updated");
      queryClient.invalidateQueries({ queryKey: ["crm-enquiries"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteEnquiryMutation = useMutation({
    mutationFn: async (id) => {
      const res = await fetchApi(`/crm/enquiries/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) throw new Error(json?.message || "Failed to delete enquiry");
      return json;
    },
    onSuccess: () => {
      toast.success("Enquiry deleted");
      queryClient.invalidateQueries({ queryKey: ["crm-enquiries"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const openWhatsAppLead = (enq) => {
    const clean = String(enq.mobile || "").replace(/\D/g, "");
    const phone = clean.length === 10 ? `91${clean}` : clean;
    const text = `Hello ${enq.name}, thank you for contacting our driving school regarding ${
      enq.interestedPackageName || "driving lessons"
    }! Would you like to confirm your batch slot or schedule a demo session?`;
    const url = phone
      ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    if (typeof window !== "undefined" && window.ipc?.send) {
      window.ipc.send("open-external-url", url);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const counts = enquiryData.counts || {};
  const enquiries = enquiryData.enquiries || [];
  const refSummary = referralData.summary || {};
  const topReferrers = referralData.topReferrers || [];
  const referralRecords = referralData.records || [];
  const existingStudents = referralData.students || [];
  const packages = referralData.packages || [];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header & Sub-tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
        <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] p-0.5 self-start">
          <button
            type="button"
            onClick={() => setSubTab("enquiries")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subTab === "enquiries"
                ? "bg-white dark:bg-[#1e222d] text-[#c1552c] shadow-xs"
                : "text-gray-600 dark:text-[#8a8d96] hover:text-gray-900 dark:hover:text-[#f2e9de]"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{t("Walk-In & Phone Enquiries")}</span>
            {(counts.followUpToday || 0) + (counts.overdueFollowUps || 0) > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#c1552c] text-white">
                {(counts.followUpToday || 0) + (counts.overdueFollowUps || 0)}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab("referrals")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              subTab === "referrals"
                ? "bg-white dark:bg-[#1e222d] text-[#c1552c] shadow-xs"
                : "text-gray-600 dark:text-[#8a8d96] hover:text-gray-900 dark:hover:text-[#f2e9de]"
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>{t("Referrals & Discounts")}</span>
          </button>
        </div>

        {subTab === "enquiries" && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t("Add Enquiry")}</span>
          </button>
        )}
      </div>

      {subTab === "enquiries" ? (
        <div className="space-y-5">
          {/* KPI Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
                  {counts.total || 0}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Total Enquiries</div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-amber-600">
                  {(counts.followUpToday || 0) + (counts.overdueFollowUps || 0)}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">
                  Follow-Ups Due / Today
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 flex items-center justify-center">
                <PhoneCall className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-purple-600">
                  {counts.trialBooked || 0}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Trial Booked</div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-600">
                  {counts.converted || 0}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Enrolled Students</div>
              </div>
            </div>
          </div>

          {/* Search & Filter Strip */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242]">
            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, source..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "ALL", label: "All" },
                { id: "DUE_TODAY", label: "Follow-Up Due" },
                { id: "NEW", label: "New" },
                { id: "FOLLOW_UP", label: "Follow-Up" },
                { id: "TRIAL_BOOKED", label: "Trial Booked" },
                { id: "CONVERTED", label: "Enrolled" },
                { id: "DROPPED", label: "Dropped" },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === pill.id
                      ? "bg-[#c1552c] text-white"
                      : "bg-gray-100 dark:bg-[#252a38] text-gray-600 dark:text-[#a1a7b5] hover:bg-gray-200 dark:hover:bg-[#323848]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {/* Enquiries Table */}
          <div className="bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] overflow-hidden shadow-xs">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50 dark:bg-[#171a22]">
                  <TableHead>Lead Details</TableHead>
                  <TableHead>Source & Interest</TableHead>
                  <TableHead>Follow-Up</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingEnquiries ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-xs text-gray-500">
                      Loading enquiries...
                    </TableCell>
                  </TableRow>
                ) : enquiries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-10 text-xs text-gray-500">
                      No enquiries matching this filter yet. Click &ldquo;Add Enquiry&rdquo; to log a walk-in or phone lead.
                    </TableCell>
                  </TableRow>
                ) : (
                  enquiries.map((enq) => {
                    const meta = STATUS_META[enq.status] || STATUS_META.NEW;
                    return (
                      <TableRow key={enq.id}>
                        <TableCell>
                          <div className="font-semibold text-sm text-gray-900 dark:text-[#f2e9de]">
                            {enq.name}
                          </div>
                          <div className="text-xs text-gray-500">{enq.mobile}</div>
                          {enq.referredByName && (
                            <div className="text-[11px] text-[#c1552c] font-medium mt-0.5">
                              Referred by: {enq.referredByName}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-semibold text-gray-800 dark:text-[#f2e9de]">
                            {enq.source}
                          </div>
                          <div className="text-xs text-gray-500">
                            {enq.interestedPackageName || "Course TBD"}
                            {enq.preferredBatchTime ? ` • ${enq.preferredBatchTime}` : ""}
                          </div>
                          {enq.notes && (
                            <div className="text-[11px] text-gray-400 truncate max-w-[220px] mt-0.5">
                              {enq.notes}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-gray-700 dark:text-[#cfd3da]">
                          {enq.followUpDate || "—"}
                        </TableCell>
                        <TableCell>
                          {enq.status === "CONVERTED" ? (
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${meta.cls}`}>
                              {meta.label}
                            </span>
                          ) : (
                            <select
                              value={enq.status}
                              onChange={(e) =>
                                quickStatusMutation.mutate({ id: enq.id, status: e.target.value })
                              }
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold border-0 cursor-pointer ${meta.cls}`}
                            >
                              {Object.entries(STATUS_META).map(([key, item]) => (
                                <option key={key} value={key}>
                                  {item.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {enq.status !== "CONVERTED" && (
                              <button
                                type="button"
                                onClick={() => onEnrollEnquiry?.(enq)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white text-xs font-semibold cursor-pointer"
                                title="Convert Enquiry into Student Enrollment"
                              >
                                <ArrowRightCircle className="w-3.5 h-3.5" />
                                <span>Enroll</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openWhatsAppLead(enq)}
                              className="p-1.5 rounded-lg bg-green-50 hover:bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400 cursor-pointer"
                              title="Follow up on WhatsApp"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(enq)}
                              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-[#252a38] text-gray-500 cursor-pointer"
                              title="Edit Enquiry"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteEnquiryMutation.mutate(enq.id)}
                              className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-gray-400 hover:text-red-600 cursor-pointer"
                              title="Delete Enquiry"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        /* SUB-TAB 2: REFERRALS & DISCOUNTS */
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
                  {refSummary.totalReferrals || 0}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Referred Enrollments</div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-600">
                  {refSummary.activeReferrersCount || 0}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Active Referrers</div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center">
                <Tag className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-blue-600">
                  {refSummary.discountedEnrollments || 0}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Discounts Applied</div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
                <IndianRupee className="w-5 h-5" />
              </div>
              <div>
                <div className="text-2xl font-bold text-amber-600">
                  {formatINR(refSummary.totalDiscountsGiven || 0)}
                </div>
                <div className="text-xs text-gray-500 dark:text-[#8a8d96]">Total Discount Given</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Top Referrers Leaderboard */}
            <div className="lg:col-span-5 bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs">
              <h3 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de] mb-3 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#c1552c]" />
                <span>Top Student Referrers</span>
              </h3>
              {loadingReferrals ? (
                <p className="text-xs text-gray-500">Loading...</p>
              ) : topReferrers.length === 0 ? (
                <p className="text-xs text-gray-500 py-6 text-center">
                  No referrals recorded yet. You can optionally link a referrer when enrolling a student.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topReferrers.map((ref, idx) => (
                    <div
                      key={ref.key}
                      className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-[#171a22] border border-gray-100 dark:border-[#2c3242]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-[#c1552c]/15 text-[#c1552c] text-xs font-bold flex items-center justify-center">
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="text-xs font-bold text-gray-900 dark:text-[#f2e9de]">
                            {ref.referrerName}
                          </div>
                          <div className="text-[11px] text-gray-500">
                            Revenue brought: {formatINR(ref.revenueGenerated)}
                          </div>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        {ref.referralsCount} referral{ref.referralsCount > 1 ? "s" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Discount & Referral Ledger */}
            <div className="lg:col-span-7 bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] overflow-hidden shadow-xs">
              <div className="p-4 border-b border-gray-100 dark:border-[#2c3242]">
                <h3 className="text-sm font-bold text-gray-900 dark:text-[#f2e9de]">
                  Referral & Optional Discount Log
                </h3>
              </div>
              <Table>
                <TableHeader>
                  <TableRow className="bg-gray-50 dark:bg-[#171a22]">
                    <TableHead>Student</TableHead>
                    <TableHead>Referred By / Coupon</TableHead>
                    <TableHead>Discount</TableHead>
                    <TableHead className="text-right">Final Fee</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {referralRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-8 text-xs text-gray-500">
                        No discounts or referrals recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    referralRecords.map((rec) => (
                      <TableRow key={rec.id}>
                        <TableCell className="text-xs font-semibold text-gray-900 dark:text-[#f2e9de]">
                          {rec.studentName}
                        </TableCell>
                        <TableCell className="text-xs text-gray-600 dark:text-[#a1a7b5]">
                          {rec.referredByName && <div>By: {rec.referredByName}</div>}
                          {rec.couponCode && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#252a38] font-mono text-[10px]">
                              {rec.couponCode}
                            </span>
                          )}
                          {!rec.referredByName && !rec.couponCode && "Direct Discount"}
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-[#c1552c]">
                          {Number(rec.discountAmount || 0) > 0
                            ? `-${formatINR(rec.discountAmount)}`
                            : "None"}
                        </TableCell>
                        <TableCell className="text-right text-xs font-bold text-gray-900 dark:text-[#f2e9de]">
                          {formatINR(rec.finalAmount)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Enquiry Dialog */}
      <Dialog open={isModalOpen} onOpenChange={(open) => !open && setIsModalOpen(false)}>
        <DialogContent className="sm:max-w-lg rounded-2xl bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242]">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Enquiry" : "Add Walk-In / Phone Enquiry"}</DialogTitle>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveEnquiryMutation.mutate(form);
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                  Full Name *
                </label>
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Rohan Deshmukh"
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                  Mobile Number *
                </label>
                <input
                  required
                  type="text"
                  value={form.mobile}
                  onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                  placeholder="10-digit mobile"
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                  Lead Source
                </label>
                <select
                  value={form.source}
                  onChange={(e) => setForm((p) => ({ ...p, source: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                >
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                  Interested Course
                </label>
                <select
                  value={form.interestedPackageId}
                  onChange={(e) => setForm((p) => ({ ...p, interestedPackageId: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                >
                  <option value="">Select Package (Optional)</option>
                  {packages.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.name} ({formatINR(pkg.price)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                  Follow-Up Date
                </label>
                <input
                  type="date"
                  value={form.followUpDate}
                  onChange={(e) => setForm((p) => ({ ...p, followUpDate: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                  Preferred Batch Time
                </label>
                <input
                  type="text"
                  value={form.preferredBatchTime}
                  onChange={(e) => setForm((p) => ({ ...p, preferredBatchTime: e.target.value }))}
                  placeholder="e.g. 08:00 AM - 09:00 AM"
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                Referred By Existing Student (Optional)
              </label>
              <select
                value={form.referredByStudentId}
                onChange={(e) => {
                  const sid = e.target.value;
                  const match = existingStudents.find((s) => s.id === sid);
                  setForm((p) => ({
                    ...p,
                    referredByStudentId: sid,
                    referredByName: match ? match.name : "",
                  }));
                }}
                className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
              >
                <option value="">No Referral</option>
                {existingStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({st.mobile})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da] block mb-1">
                Notes / Discussion Summary
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="e.g. Wants morning automatic car batch, asked for callback tomorrow"
                className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 dark:border-[#323848] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveEnquiryMutation.isPending}
                className="px-5 py-2 rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {saveEnquiryMutation.isPending ? "Saving..." : editingId ? "Update Enquiry" : "Save Enquiry"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
