"use client";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import { Button } from "../../components/ui/button";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { fetchApi } from "@/lib/api";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Package,
  Plus,
  Search,
  IndianRupee,
  Users,
  CheckCircle2,
  Edit3,
  Trash2,
  MoreVertical,
  Clock,
  Power,
} from "lucide-react";

const PREDEFINED_PACKAGES = [
  { name: "Basic Two-Wheeler", price: 2500, duration: 15 },
  { name: "Standard Four-Wheeler (Manual)", price: 4500, duration: 21 },
  { name: "Standard Four-Wheeler (Automatic)", price: 5000, duration: 21 },
  { name: "Refresher Course (Four-Wheeler)", price: 2000, duration: 7 },
  { name: "Comprehensive (Two + Four Wheeler)", price: 6500, duration: 30 },
];

function formatINR(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

export function PackagesTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [isOpen, setIsOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [formData, setFormData] = useState({
    name: "",
    price: 4500,
    duration: 21,
    isActive: true,
  });

  const [maxPriceLimit, setMaxPriceLimit] = useState(10000);
  const [packageSelection, setPackageSelection] = useState("");
  const [isCustomPackage, setIsCustomPackage] = useState(false);

  const {
    data: packagePayload = {
      data: [],
      summary: { totalPackages: 0, activePackages: 0, inactivePackages: 0, totalEnrolled: 0, avgPrice: 0 },
    },
    isLoading,
  } = useQuery({
    queryKey: ["packages", searchTerm, statusFilter],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (searchTerm.trim()) qs.set("search", searchTerm.trim());
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      const res = await fetchApi(`/packages?${qs.toString()}`);
      const json = await res.json();
      if (json?.status) {
        return {
          data: json.data || [],
          summary: json.summary || {},
        };
      }
      return { data: [], summary: {} };
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (payload) => {
      const url = editingPkg ? `/packages/${editingPkg.id}` : "/package-setup";
      const method = editingPkg ? "PUT" : "POST";
      const res = await fetchApi(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Failed to save package");
      }
      return json;
    },
    onSuccess: (json) => {
      toast.success(json?.message || (editingPkg ? "Package updated!" : "Package created!"));
      handleOpenChange(false);
      queryClient.invalidateQueries({ queryKey: ["packages"] });
      queryClient.invalidateQueries({ queryKey: ["support-data"] });
    },
    onError: (error) => {
      toast.error(error?.message || "Failed to save package");
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, isActive }) => {
      const res = await fetchApi(`/packages/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Failed to update package status");
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Package status updated!");
      queryClient.invalidateQueries({ queryKey: ["packages"] });
      queryClient.invalidateQueries({ queryKey: ["support-data"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => {
      const res = await fetchApi(`/packages/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Failed to delete package");
      }
      return json;
    },
    onSuccess: () => {
      toast.success("Package deleted successfully");
      queryClient.invalidateQueries({ queryKey: ["packages"] });
      queryClient.invalidateQueries({ queryKey: ["support-data"] });
    },
    onError: (err) => toast.error(err.message),
  });

  const handleOpenChange = (open) => {
    setIsOpen(open);
    if (!open) {
      setEditingPkg(null);
      setFormData({ name: "", price: 4500, duration: 21, isActive: true });
      setPackageSelection("");
      setIsCustomPackage(false);
      setMaxPriceLimit(10000);
    }
  };

  const openCreateModal = () => {
    setEditingPkg(null);
    setFormData({ name: "", price: 4500, duration: 21, isActive: true });
    setPackageSelection("");
    setIsCustomPackage(false);
    setMaxPriceLimit(10000);
    setIsOpen(true);
  };

  const openEditModal = (pkg) => {
    const pPrice = Number(pkg.price || 0);
    let maxL = 10000;
    while (pPrice >= maxL) maxL *= 2;
    setEditingPkg(pkg);
    setMaxPriceLimit(maxL);
    setIsCustomPackage(true);
    setPackageSelection("Other");
    setFormData({
      name: pkg.name || "",
      price: pPrice,
      duration: Number(pkg.duration || 1),
      isActive: pkg.isActive !== false,
    });
    setIsOpen(true);
  };

  const handlePackageSelect = (value) => {
    setPackageSelection(value);
    if (value === "Other") {
      setIsCustomPackage(true);
      setFormData((p) => ({ ...p, name: "", price: 0, duration: 15 }));
      setMaxPriceLimit(10000);
    } else {
      setIsCustomPackage(false);
      const selected = PREDEFINED_PACKAGES.find((pkg) => pkg.name === value);
      if (selected) {
        let newMax = 10000;
        while (selected.price >= newMax) newMax *= 2;
        setMaxPriceLimit(newMax);
        setFormData({
          name: selected.name,
          price: selected.price,
          duration: selected.duration,
          isActive: true,
        });
      }
    }
  };

  const handleSavePackage = () => {
    if (!String(formData.name || "").trim()) {
      toast.error("Package name is required");
      return;
    }
    if (Number(formData.duration) < 1) {
      toast.error("Duration must be at least 1 day");
      return;
    }
    saveMutation.mutate({
      name: formData.name.trim(),
      price: Number(formData.price || 0),
      duration: Number(formData.duration || 1),
      isActive: Boolean(formData.isActive),
    });
  };

  const handleDeleteClick = (pkg) => {
    const enrolledMsg =
      pkg.enrolledCount > 0
        ? ` (${pkg.enrolledCount} enrolled student records will keep their course history)`
        : "";
    if (confirm(`Delete package "${pkg.name}"?${enrolledMsg}`)) {
      deleteMutation.mutate(pkg.id);
    }
  };

  const packages = packagePayload.data || [];
  const summary = packagePayload.summary || {};

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Full-Width 4-Card Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-1">
              {t("Total Packages")}
            </p>
            <div className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
              {summary.totalPackages || 0}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Course plans configured</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/40 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
              {t("Active Packages")}
            </p>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {summary.activePackages || 0}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Available for new admissions</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-1">
              Total Enrollments
            </p>
            <div className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
              {summary.totalEnrolled || 0}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Students across all plans</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-1">
              Average Course Fee
            </p>
            <div className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
              {formatINR(summary.avgPrice || 0)}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Per driving package</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <IndianRupee className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search, Filter & Add Package Toolbar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search packages by name..."
              className="w-full bg-gray-50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg pl-9 pr-4 py-2 text-sm text-gray-900 dark:text-[#f2e9de] placeholder-gray-400 focus:outline-none focus:border-[#c1552c] focus:ring-1 focus:ring-[#c1552c]"
            />
          </div>

          <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] p-0.5">
            {[
              { id: "ALL", label: "All" },
              { id: "ACTIVE", label: "Active" },
              { id: "INACTIVE", label: "Inactive" },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  statusFilter === pill.id
                    ? "bg-white dark:bg-[#1e222d] text-[#c1552c] shadow-xs"
                    : "text-gray-600 dark:text-[#8a8d96] hover:text-gray-900 dark:hover:text-[#f2e9de]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="bg-[#c1552c] hover:bg-[#a64724] text-white font-semibold text-xs rounded-lg px-4 py-2.5 transition-colors shadow-sm shadow-[#c1552c]/20 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t("Add Package")}</span>
        </button>
      </div>

      {/* Package Catalog Table */}
      <div className="bg-white dark:bg-[#1e222d] rounded-xl shadow-xs border border-gray-200 dark:border-[#2c3242] overflow-hidden">
        <Table>
          <TableHeader className="bg-gray-50/70 dark:bg-[#171a22]/70">
            <TableRow className="border-gray-200 dark:border-[#2c3242]">
              <TableHead className="font-semibold">{t("Package Info")}</TableHead>
              <TableHead className="font-semibold">{t("Price")}</TableHead>
              <TableHead className="font-semibold">{t("Duration (Days)")}</TableHead>
              <TableHead className="font-semibold">{t("Enrollments")}</TableHead>
              <TableHead className="font-semibold">{t("Status")}</TableHead>
              <TableHead className="text-right font-semibold">{t("Actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-xs text-gray-500">
                  Loading packages...
                </TableCell>
              </TableRow>
            ) : packages.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-10 text-xs text-gray-500">
                  No packages found. Click &ldquo;Add Package&rdquo; to create your first course plan.
                </TableCell>
              </TableRow>
            ) : (
              packages.map((pkg) => (
                <TableRow
                  key={pkg.id}
                  onClick={() => openEditModal(pkg)}
                  className="border-gray-200 dark:border-[#2c3242] hover:bg-orange-50/30 dark:hover:bg-[#252a38]/50 transition-colors cursor-pointer"
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c] flex items-center justify-center shrink-0">
                        <Package className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-gray-900 dark:text-[#f2e9de]">
                          {pkg.name}
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-[#8a8d96]">
                          ₹{Math.round(Number(pkg.price || 0) / Math.max(1, Number(pkg.duration || 1)))} / day avg
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm font-bold text-gray-900 dark:text-[#f2e9de]">
                    {formatINR(pkg.price)}
                  </TableCell>
                  <TableCell className="text-xs font-medium text-gray-600 dark:text-[#cfd3da]">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gray-100 dark:bg-[#252a38]">
                      <Clock className="w-3 h-3 text-[#c1552c]" />
                      {pkg.duration} Days
                    </span>
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                    {pkg.enrolledCount || 0} student{(pkg.enrolledCount || 0) === 1 ? "" : "s"}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        pkg.isActive !== false
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : "bg-gray-100 text-gray-600 dark:bg-[#252a38] dark:text-[#8a8d96]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                          pkg.isActive !== false ? "bg-emerald-500" : "bg-gray-400"
                        }`}
                      />
                      {pkg.isActive !== false ? "Active" : "Inactive"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(pkg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#252a38] dark:hover:bg-[#323848] text-xs font-semibold text-gray-700 dark:text-[#f2e9de] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3 text-[#c1552c]" />
                        <span>Edit</span>
                      </button>

                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="p-2 text-gray-400 hover:text-[#c1552c] rounded-lg hover:bg-orange-50 dark:hover:bg-[#252a38] cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-44 p-1" align="end">
                          <button
                            type="button"
                            onClick={() => openEditModal(pkg)}
                            className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#2c3242] rounded-md flex items-center gap-2 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#c1552c]" />
                            <span>Edit Package</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              toggleStatusMutation.mutate({
                                id: pkg.id,
                                isActive: pkg.isActive === false,
                              })
                            }
                            className="w-full text-left px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-md flex items-center gap-2 cursor-pointer"
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{pkg.isActive !== false ? "Deactivate" : "Activate"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(pkg)}
                            className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete Package</span>
                          </button>
                        </PopoverContent>
                      </Popover>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add / Edit Package Modal */}
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-[500px] bg-white dark:bg-[#1e222d] border-gray-200 dark:border-[#2c3242] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-gray-900 dark:text-[#f2e9de]">
              {editingPkg ? `Edit Package — ${editingPkg.name}` : t("Add New Package")}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {!editingPkg && (
              <div className="space-y-2 relative z-50">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Select Package Type
                </label>
                <Select onValueChange={handlePackageSelect} value={packageSelection}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose a standard package or custom" />
                  </SelectTrigger>
                  <SelectContent>
                    <div className="flex flex-col">
                      {PREDEFINED_PACKAGES.map((pkg) => (
                        <SelectItem key={pkg.name} value={pkg.name}>
                          {pkg.name} ({formatINR(pkg.price)} · {pkg.duration}d)
                        </SelectItem>
                      ))}
                      <SelectItem
                        value="Other"
                        className="font-medium border-t border-gray-200 dark:border-[#2c3242] mt-1 pt-2"
                      >
                        Other (Create custom package)
                      </SelectItem>
                    </div>
                  </SelectContent>
                </Select>
              </div>
            )}

            {(editingPkg || isCustomPackage) && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Package Name *
                </label>
                <input
                  name="name"
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Standard Four-Wheeler (Manual)"
                  required
                  className="flex h-10 w-full rounded-lg border border-gray-300 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-sm text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
                />
              </div>
            )}

            {/* Price: Both direct number input + slider */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center gap-3">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Course Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.price}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value || 0));
                    if (val >= maxPriceLimit) setMaxPriceLimit(Math.max(10000, val * 2));
                    setFormData((p) => ({ ...p, price: val }));
                  }}
                  className="w-32 text-right font-bold text-sm rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-1.5 text-[#c1552c]"
                />
              </div>
              <Slider
                value={[Math.min(Number(formData.price || 0), maxPriceLimit)]}
                min={0}
                max={maxPriceLimit}
                step={50}
                onValueChange={(val) => {
                  const newPrice = val[0];
                  if (newPrice >= maxPriceLimit) setMaxPriceLimit((prev) => prev * 2);
                  setFormData((p) => ({ ...p, price: newPrice }));
                }}
              />
            </div>

            {/* Duration: Both direct number input + slider */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center gap-3">
                <label className="text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                  Course Duration (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="180"
                  value={formData.duration}
                  onChange={(e) => {
                    const val = Math.max(1, parseInt(e.target.value || "1", 10) || 1);
                    setFormData((p) => ({ ...p, duration: val }));
                  }}
                  className="w-24 text-right font-bold text-sm rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-1.5 text-[#c1552c]"
                />
              </div>
              <Slider
                value={[Math.min(Number(formData.duration || 1), 60)]}
                min={1}
                max={60}
                step={1}
                onValueChange={(val) => setFormData((p) => ({ ...p, duration: val[0] }))}
              />
            </div>

            {editingPkg && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-[#cfd3da] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(formData.isActive)}
                  onChange={(e) => setFormData((p) => ({ ...p, isActive: e.target.checked }))}
                  className="rounded border-gray-300 text-[#c1552c] focus:ring-[#c1552c]"
                />
                <span>Package is Active (available for new student enrollments)</span>
              </label>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSavePackage}
                className="bg-[#c1552c] hover:bg-[#a84a26] text-white cursor-pointer"
                disabled={!formData.name || saveMutation.isPending}
              >
                {saveMutation.isPending ? "Saving..." : editingPkg ? "Update Package" : "Save Package"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
