"use client";
import React, { useEffect, useState } from "react";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../components/ui/popover";
import {
  Car,
  Wrench,
  ShieldAlert,
  CheckCircle2,
  Search,
  Gauge,
  Calendar,
  MoreVertical,
  Edit3,
  Trash2,
  Plus,
} from "lucide-react";
import { fetchApi } from "@/lib/api";

const INDIAN_CARS = [
  "Maruti Suzuki Swift",
  "Maruti Suzuki Alto",
  "Maruti Suzuki WagonR",
  "Maruti Suzuki Baleno",
  "Hyundai i10",
  "Hyundai i20",
  "Hyundai Creta",
  "Tata Tiago",
  "Tata Punch",
  "Tata Nexon",
  "Mahindra Bolero",
  "Mahindra XUV300",
  "Kia Seltos",
  "Toyota Innova",
  "Honda City",
];

const maintenanceTypes = [
  "OIL_CHANGE",
  "OIL_FILTER",
  "AIR_FILTER",
  "TYRE_CHECK",
  "TYRE_REPLACEMENT",
  "BRAKE_CHECK",
  "BRAKE_PAD_REPLACEMENT",
  "BATTERY_CHECK",
  "BATTERY_REPLACEMENT",
  "ENGINE_CHECK",
  "COOLANT",
  "BRAKE_FLUID",
  "TRANSMISSION_FLUID",
  "AC_SERVICE",
  "WHEEL_ALIGNMENT",
  "WHEEL_BALANCING",
  "GENERAL_CHECKUP",
  "REPAIR",
  "CAR_WASH",
  "POLISHING",
];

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

export function VehiclesTab() {
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const totalSteps = 2;
  const [isOpen, setIsOpen] = useState(false);

  const [carSelection, setCarSelection] = useState("");
  const [isCustomCar, setIsCustomCar] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [alertInfo, setAlertInfo] = useState({
    open: false,
    title: "",
    message: "",
  });

  const [formData, setFormData] = useState({
    name: "",
    transmission: "",
    car_Number: "",
    car_year: "",
    odometerKm: "",
    insuranceExpiry: "",
    pucExpiry: "",
    maintenanceTypes: [],
  });

  const [vehicles, setVehicles] = useState({
    data: [],
    summary: {
      totalFleet: 0,
      availableCount: 0,
      maintenanceCount: 0,
      onLessonCount: 0,
      complianceAlertCount: 0,
    },
    pagination: {
      currentPage: 1,
      limit: 10,
      totalCars: 0,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });

  // Manage / Edit / Log Service Modal state
  const [manageTarget, setManageTarget] = useState(null);
  const [manageForm, setManageForm] = useState({
    name: "",
    car_Number: "",
    car_year: "",
    transmission: "Manual",
    odometerKm: 0,
    statusOverride: "Available",
    insuranceExpiry: "",
    pucExpiry: "",
    notes: "",
  });
  const [serviceCost, setServiceCost] = useState("");
  const [serviceNote, setServiceNote] = useState("");
  const [savingManage, setSavingManage] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearchTerm(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleCarSelect = (value) => {
    setCarSelection(value);
    if (value === "Other") {
      setIsCustomCar(true);
      setFormData((prev) => ({ ...prev, name: "" }));
    } else {
      setIsCustomCar(false);
      setFormData((prev) => ({ ...prev, name: value }));
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const toggleMaintenanceType = (type) => {
    setFormData((prev) => {
      const types = prev.maintenanceTypes || [];
      const exists = types.find((t) => t.type === type);
      if (exists) {
        return { ...prev, maintenanceTypes: types.filter((t) => t.type !== type) };
      } else {
        const defaultInterval = type === "OIL_CHANGE" ? 90 : type === "CAR_WASH" ? 15 : 180;
        return { ...prev, maintenanceTypes: [...types, { type, intervalDays: defaultInterval }] };
      }
    });
  };

  const updateMaintenanceInterval = (type, interval) => {
    setFormData((prev) => {
      const types = [...(prev.maintenanceTypes || [])];
      const idx = types.findIndex((t) => t.type === type);
      if (idx !== -1) {
        types[idx] = { ...types[idx], intervalDays: interval === "" ? "" : parseInt(interval, 10) || 0 };
      }
      return { ...prev, maintenanceTypes: types };
    });
  };

  const handleOpenChange = (open) => {
    setIsOpen(open);
    if (!open) {
      setTimeout(() => setStep(1), 300);
      setFormData({
        name: "",
        transmission: "",
        car_Number: "",
        car_year: "",
        odometerKm: "",
        insuranceExpiry: "",
        pucExpiry: "",
        maintenanceTypes: [],
      });
      setCarSelection("");
      setIsCustomCar(false);
    }
  };

  const nextStep = () => {
    if (step === 1) {
      if (!formData.name || !formData.transmission || !formData.car_Number || !formData.car_year) {
        setAlertInfo({
          open: true,
          title: "Missing Details",
          message: "Please fill all details (Name, Transmission, Plate Number, Year).",
        });
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, totalSteps));
  };

  const prevStep = () => setStep((prev) => Math.max(prev - 1, 1));

  const fetchCarsData = async (targetPage = page, targetSearch = searchTerm, targetStatus = statusFilter) => {
    try {
      const qs = new URLSearchParams({
        page: String(targetPage),
        limit: "10",
      });
      if (targetSearch) qs.set("search", targetSearch);
      if (targetStatus && targetStatus !== "ALL") qs.set("status", targetStatus);

      const res = await fetchApi(`/get-cars?${qs.toString()}`);
      const data = await res.json();

      if (data && data.status) {
        setVehicles({
          data: data.data || [],
          summary: data.summary || {
            totalFleet: (data.data || []).length,
            availableCount: (data.data || []).filter((v) => v.status === "Available").length,
            maintenanceCount: (data.data || []).filter((v) => v.status === "Maintenance").length,
            onLessonCount: 0,
            complianceAlertCount: 0,
          },
          pagination: data.pagination || {},
        });
      }
    } catch (error) {
      console.error("Failed to load vehicles:", error);
    }
  };

  useEffect(() => {
    fetchCarsData(page, searchTerm, statusFilter);
  }, [page, searchTerm, statusFilter]);

  const handleSaveCar = async () => {
    if (formData.maintenanceTypes.length === 0) {
      setAlertInfo({
        open: true,
        title: "Missing Details",
        message: "Please select at least one Maintenance Type.",
      });
      return;
    }

    try {
      const res = await fetchApi("/create-car", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok || !json?.status) {
        toast.error(json?.message || "Failed to create vehicle");
        return;
      }

      toast.success(json?.message || "Vehicle created successfully");
      handleOpenChange(false);
      fetchCarsData(1, searchTerm, statusFilter);
    } catch (error) {
      console.error("Failed to save car:", error);
      toast.error("An unexpected error occurred.");
    }
  };

  const openManageModal = (vehicle) => {
    setManageTarget(vehicle);
    setManageForm({
      name: vehicle.name || "",
      car_Number: vehicle.car_Number || "",
      car_year: String(vehicle.car_year || ""),
      transmission: vehicle.transmission || "Manual",
      odometerKm: vehicle.odometerKm || 0,
      statusOverride: vehicle.statusOverride || vehicle.status || "Available",
      insuranceExpiry: vehicle.insuranceExpiry || "",
      pucExpiry: vehicle.pucExpiry || "",
      notes: vehicle.notes || "",
    });
    setServiceCost("");
    setServiceNote("");
  };

  const handleSaveManage = async (e) => {
    e.preventDefault();
    if (!manageTarget || savingManage) return;
    setSavingManage(true);
    try {
      const res = await fetchApi(`/update-car/${manageTarget.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(manageForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        toast.error(json?.message || "Failed to update vehicle");
        return;
      }
      toast.success(json.message || "Vehicle updated!");
      setManageTarget(null);
      fetchCarsData(page, searchTerm, statusFilter);
    } catch {
      toast.error("Failed to update vehicle");
    } finally {
      setSavingManage(false);
    }
  };

  const handleLogServiceDone = async (vehicle, costVal = 0, noteVal = "") => {
    if (!vehicle || savingManage) return;
    setSavingManage(true);
    try {
      const res = await fetchApi(`/cars/${vehicle.id}/service-done`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          odometerKm: manageTarget?.id === vehicle.id ? manageForm.odometerKm : vehicle.odometerKm,
          serviceCost: Number(costVal || 0),
          serviceNote: noteVal,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        toast.error(json?.message || "Failed to log service");
        return;
      }
      toast.success(json.message || "Service logged & vehicle marked Available!");
      setManageTarget(null);
      fetchCarsData(page, searchTerm, statusFilter);
    } catch {
      toast.error("Failed to log service");
    } finally {
      setSavingManage(false);
    }
  };

  const handleQuickStatusChange = async (vehicle, nextStatus) => {
    try {
      const res = await fetchApi(`/update-car/${vehicle.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ statusOverride: nextStatus }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        toast.error(json?.message || "Failed to update status");
        return;
      }
      toast.success(`${vehicle.name} marked ${nextStatus}`);
      fetchCarsData(page, searchTerm, statusFilter);
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleDeleteCar = async (vehicle) => {
    if (!confirm(`Delete vehicle ${vehicle.name} (${vehicle.car_Number})?`)) return;
    try {
      const res = await fetchApi(`/delete-car/${vehicle.id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.status) {
        toast.error(json?.message || "Failed to delete vehicle");
        return;
      }
      toast.success("Vehicle deleted");
      fetchCarsData(page, searchTerm, statusFilter);
    } catch {
      toast.error("Failed to delete vehicle");
    }
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from(new Array(20), (_val, index) => currentYear - index);
  const summary = vehicles.summary || {};

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Balanced 4-Card Fleet Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-1">
              Total Fleet
            </p>
            <div className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
              {summary.totalFleet || 0}
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Registered training cars</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-[#252a38] text-slate-700 dark:text-[#f2e9de] flex items-center justify-center shrink-0">
            <Car className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-emerald-200/80 dark:border-emerald-900/40 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
              Fleet Availability
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {summary.availableCount || 0}
              </span>
              <span className="text-xs text-gray-500 dark:text-[#8a8d96]">
                / {summary.totalFleet || 0} Ready
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Active for lessons</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div
          className={`bg-white dark:bg-[#1e222d] p-5 rounded-xl border shadow-xs flex items-center justify-between ${
            (summary.maintenanceCount || 0) > 0
              ? "border-rose-200 dark:border-rose-900/40"
              : "border-gray-200 dark:border-[#2c3242]"
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-1">
              Maintenance Alerts
            </p>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-2xl font-bold ${
                  (summary.maintenanceCount || 0) > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-gray-900 dark:text-[#f2e9de]"
                }`}
              >
                {summary.maintenanceCount || 0}
              </span>
              <span className="text-xs text-gray-500 dark:text-[#8a8d96]">
                {(summary.maintenanceCount || 0) === 1 ? "Needs Service" : "Need Service"}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Scheduled / in repair</p>
          </div>
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              (summary.maintenanceCount || 0) > 0
                ? "bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                : "bg-gray-100 dark:bg-[#252a38] text-gray-500"
            }`}
          >
            <Wrench className="w-5 h-5" />
          </div>
        </div>

        <div
          className={`bg-white dark:bg-[#1e222d] p-5 rounded-xl border shadow-xs flex items-center justify-between ${
            (summary.complianceAlertCount || 0) > 0
              ? "border-amber-200 dark:border-amber-900/40"
              : "border-gray-200 dark:border-[#2c3242]"
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-[#8a8d96] mb-1">
              Insurance &amp; PUC
            </p>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`text-2xl font-bold ${
                  (summary.complianceAlertCount || 0) > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-gray-900 dark:text-[#f2e9de]"
                }`}
              >
                {summary.complianceAlertCount || 0}
              </span>
              <span className="text-xs text-gray-500 dark:text-[#8a8d96]">Due / Expiring</span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">Within 15 days</p>
          </div>
          <div
            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              (summary.complianceAlertCount || 0) > 0
                ? "bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                : "bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c]"
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Header Search, Filter Pills & Add Vehicle */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("Search vehicles (make, plate, trainer)...")}
              className="w-full bg-gray-50 dark:bg-[#171a22] border border-gray-300 dark:border-[#3a3d45] rounded-lg pl-9 pr-4 py-2 text-sm text-gray-900 dark:text-[#f2e9de] placeholder-gray-400 dark:placeholder-[#5a5f6e] focus:outline-none focus:border-[#c1552c] focus:ring-1 focus:ring-[#c1552c]"
            />
          </div>

          <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] p-0.5">
            {[
              { id: "ALL", label: "All" },
              { id: "Available", label: "Available" },
              { id: "Maintenance", label: "Maintenance" },
              { id: "COMPLIANCE_ALERT", label: "Ins / PUC Alert" },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setPage(1);
                  setStatusFilter(pill.id);
                }}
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

        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <button className="bg-[#c1552c] hover:bg-[#a64724] text-white font-semibold text-xs rounded-lg px-4 py-2.5 transition-colors shadow-sm shadow-[#c1552c]/20 inline-flex items-center gap-1.5 cursor-pointer shrink-0">
              <Plus className="w-4 h-4" />
              <span>{t("Add Vehicle")}</span>
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-md transition-all duration-300">
            <DialogHeader>
              <DialogTitle>Add Vehicle</DialogTitle>
              <DialogDescription>
                Step {step} of {totalSteps}:{" "}
                {step === 1 ? "Vehicle Details" : "Maintenance & Compliance Schedule"}
              </DialogDescription>
            </DialogHeader>

            <div className="w-full bg-gray-200 dark:bg-[#3a3d45] rounded-full h-1.5 mt-2 mb-4">
              <div
                className="bg-[#c1552c] h-1.5 rounded-full transition-all duration-300 ease-in-out"
                style={{ width: `${(step / totalSteps) * 100}%` }}
              ></div>
            </div>

            <div className="min-h-[250px] py-2 relative">
              {step === 1 && (
                <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-300">
                  <div className="space-y-2 relative z-50">
                    <label className="text-sm font-medium text-gray-700 dark:text-[#cfd3da]">
                      Vehicle Name / Model
                    </label>
                    <Select onValueChange={handleCarSelect} value={carSelection}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select a car model" />
                      </SelectTrigger>
                      <SelectContent>
                        <div className="grid grid-cols-2 gap-1 p-1 max-h-60 overflow-y-auto">
                          {INDIAN_CARS.map((car) => (
                            <SelectItem key={car} value={car}>
                              {car}
                            </SelectItem>
                          ))}
                          <SelectItem
                            value="Other"
                            className="col-span-2 font-medium border-t border-gray-200 dark:border-[#2c3242] mt-1 pt-2"
                          >
                            Other (Enter manually)
                          </SelectItem>
                        </div>
                      </SelectContent>
                    </Select>

                    {isCustomCar && (
                      <div className="pt-2">
                        <input
                          name="name"
                          placeholder="E.g. Toyota Corolla"
                          onChange={handleChange}
                          value={formData.name}
                          required
                          className="flex h-10 w-full rounded-md border border-gray-300 dark:border-[#3a3d45] bg-transparent px-3 py-2 text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-[#cfd3da]">
                      License Plate Number
                    </label>
                    <input
                      name="car_Number"
                      placeholder="E.g. MH-12-AB-1234"
                      onChange={handleChange}
                      value={formData.car_Number}
                      className="flex h-10 w-full rounded-md border border-gray-300 dark:border-[#3a3d45] bg-transparent px-3 py-2 text-sm text-gray-900 dark:text-[#f2e9de] placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#c1552c]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2 relative z-20">
                      <label className="text-sm font-medium text-gray-700 dark:text-[#cfd3da]">
                        Transmission
                      </label>
                      <Select
                        value={formData.transmission}
                        onValueChange={(val) =>
                          handleChange({ target: { name: "transmission", value: val } })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Automatic">Automatic</SelectItem>
                          <SelectItem value="Manual">Manual</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2 relative z-10">
                      <label className="text-sm font-medium text-gray-700 dark:text-[#cfd3da]">
                        Car Year
                      </label>
                      <Select
                        value={formData.car_year}
                        onValueChange={(val) =>
                          handleChange({ target: { name: "car_year", value: val } })
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Year" />
                        </SelectTrigger>
                        <SelectContent>
                          {years.map((year) => (
                            <SelectItem key={year} value={year.toString()}>
                              {year}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-[#cfd3da]">
                      Current Odometer (km) — Optional
                    </label>
                    <input
                      name="odometerKm"
                      type="number"
                      min="0"
                      placeholder="e.g. 24500"
                      onChange={handleChange}
                      value={formData.odometerKm}
                      className="flex h-10 w-full rounded-md border border-gray-300 dark:border-[#3a3d45] bg-transparent px-3 py-2 text-sm text-gray-900 dark:text-[#f2e9de]"
                    />
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4 animate-in slide-in-from-right-4 fade-in duration-300">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-gray-700 dark:text-[#cfd3da] block mb-1">
                        Insurance Expiry (Optional)
                      </label>
                      <input
                        type="date"
                        name="insuranceExpiry"
                        value={formData.insuranceExpiry}
                        onChange={handleChange}
                        className="w-full h-9 rounded-md border border-gray-300 dark:border-[#3a3d45] bg-transparent px-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-700 dark:text-[#cfd3da] block mb-1">
                        PUC Expiry (Optional)
                      </label>
                      <input
                        type="date"
                        name="pucExpiry"
                        value={formData.pucExpiry}
                        onChange={handleChange}
                        className="w-full h-9 rounded-md border border-gray-300 dark:border-[#3a3d45] bg-transparent px-2.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-gray-700 dark:text-[#cfd3da]">
                      Maintenance Types &amp; Intervals (Days)
                    </label>
                    <div className="max-h-52 overflow-y-auto border border-gray-300 dark:border-[#3a3d45] rounded-md p-2 bg-transparent grid grid-cols-1 gap-2">
                      {maintenanceTypes.map((type) => {
                        const selectedType = formData.maintenanceTypes.find((t) => t.type === type);
                        const isSelected = !!selectedType;

                        return (
                          <div
                            key={type}
                            className="flex items-center justify-between p-2 rounded hover:bg-gray-50 dark:hover:bg-[#2c3242]"
                          >
                            <div className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                id={`maint-${type}`}
                                checked={isSelected}
                                onChange={() => toggleMaintenanceType(type)}
                                className="w-4 h-4 rounded border-gray-300 dark:border-[#3a3d45] text-[#c1552c] focus:ring-[#c1552c] cursor-pointer"
                              />
                              <label
                                htmlFor={`maint-${type}`}
                                className="text-sm text-gray-700 dark:text-[#cfd3da] cursor-pointer select-none"
                              >
                                {type.replace(/_/g, " ")}
                              </label>
                            </div>
                            {isSelected && (
                              <input
                                type="number"
                                placeholder="Days"
                                value={selectedType.intervalDays || ""}
                                onChange={(e) => updateMaintenanceInterval(type, e.target.value)}
                                className="w-20 h-8 text-sm rounded-md border border-gray-300 dark:border-[#3a3d45] bg-transparent px-2 text-gray-900 dark:text-[#f2e9de] focus:outline-none focus:ring-1 focus:ring-[#c1552c]"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="flex justify-between items-center sm:justify-between pt-4 mt-2 border-t border-gray-100 dark:border-[#2c3242]">
              <div>
                {step > 1 ? (
                  <button
                    onClick={prevStep}
                    className="px-4 py-2 border border-gray-300 dark:border-[#3a3d45] text-gray-700 dark:text-[#cfd3da] rounded-lg hover:bg-gray-50 dark:hover:bg-[#2c3242] transition-colors text-sm font-medium"
                  >
                    Back
                  </button>
                ) : (
                  <button
                    onClick={() => handleOpenChange(false)}
                    className="px-4 py-2 border border-gray-300 dark:border-[#3a3d45] text-gray-700 dark:text-[#cfd3da] rounded-lg hover:bg-gray-50 dark:hover:bg-[#2c3242] transition-colors text-sm font-medium"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div>
                {step < totalSteps ? (
                  <button
                    onClick={nextStep}
                    className="px-6 py-2 bg-[#1e222d] dark:bg-gray-700 text-white rounded-lg hover:bg-black dark:hover:bg-gray-600 transition-colors text-sm font-medium"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    onClick={handleSaveCar}
                    className="px-6 py-2 bg-[#c1552c] text-white rounded-lg hover:bg-[#a64724] transition-colors shadow-sm shadow-[#c1552c]/20 text-sm font-medium"
                  >
                    Save Vehicle
                  </button>
                )}
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Vehicles Table */}
      <div className="bg-white dark:bg-[#1e222d] rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-gray-50/70 dark:bg-[#171a22]/70">
              <TableHead>{t("Vehicle Model")}</TableHead>
              <TableHead>{t("License Plate")}</TableHead>
              <TableHead>{t("Transmission")}</TableHead>
              <TableHead>{t("Odometer")}</TableHead>
              <TableHead>{t("Assigned To")}</TableHead>
              <TableHead>{t("Service & Compliance")}</TableHead>
              <TableHead>{t("Status")}</TableHead>
              <TableHead className="text-right">{t("Actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {vehicles.data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-xs text-gray-500">
                  No vehicles found matching your search or filter.
                </TableCell>
              </TableRow>
            ) : (
              vehicles.data.map((vehicle) => (
                <TableRow
                  key={vehicle.id}
                  onClick={() => openManageModal(vehicle)}
                  className="group cursor-pointer hover:bg-orange-50/30 dark:hover:bg-[#252a38]/50 transition-colors"
                >
                  <TableCell>
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-10 rounded-lg bg-orange-50 dark:bg-[#c1552c]/15 flex items-center justify-center text-[#c1552c] shrink-0">
                        <Car className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-semibold text-gray-900 dark:text-[#f2e9de] group-hover:text-[#c1552c] transition-colors">
                          {vehicle.name}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-[#8a8d96]">
                          {vehicle.car_year} • {vehicle.activeStudentsCount || 0} active learners
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="text-xs font-mono font-bold uppercase tracking-wider bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-400 px-2.5 py-1 rounded border border-amber-200 dark:border-amber-700/50 inline-block">
                      {vehicle.car_Number}
                    </span>
                  </TableCell>
                  <TableCell>
                    {vehicle.transmission === "Manual" ? (
                      <span className="bg-gray-100 dark:bg-[#252a38] px-2.5 py-1 rounded text-xs font-medium text-gray-700 dark:text-gray-300">
                        Manual
                      </span>
                    ) : (
                      <span className="bg-blue-50 dark:bg-blue-900/20 px-2.5 py-1 rounded text-xs font-medium text-blue-600 dark:text-blue-400">
                        Automatic
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                      <Gauge className="w-3.5 h-3.5 text-gray-400" />
                      {vehicle.mileage || "0 km"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div
                      className={`text-xs capitalize ${
                        vehicle.instructor === "Unassigned"
                          ? "text-gray-400 dark:text-gray-500 italic"
                          : "text-gray-700 dark:text-[#cfd3da] font-medium"
                      }`}
                    >
                      {vehicle.instructor}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1 text-[11px]">
                      <div className="text-gray-600 dark:text-[#a1a7b5] flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-gray-400" />
                        <span>
                          Next Service:{" "}
                          <strong className="text-gray-800 dark:text-[#f2e9de]">
                            {vehicle.nextServiceDate ? formatShortDate(vehicle.nextServiceDate) : "Not set"}
                          </strong>
                        </span>
                      </div>
                      {vehicle.hasComplianceAlert && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                          <ShieldAlert className="w-3 h-3" />
                          Ins / PUC Renewal Due
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span
                      className={`px-2.5 py-1 text-xs font-semibold rounded-full border inline-flex items-center w-fit ${
                        vehicle.status === "Available"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                          : vehicle.status === "On Lesson"
                          ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800"
                          : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                          vehicle.status === "Available"
                            ? "bg-emerald-500"
                            : vehicle.status === "On Lesson"
                            ? "bg-blue-500"
                            : "bg-rose-500"
                        }`}
                      />
                      {vehicle.status || "Available"}
                    </span>
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          className="p-2 text-gray-400 hover:text-[#c1552c] dark:text-[#8a8d96] rounded-lg hover:bg-orange-50 dark:hover:bg-[#252a38] transition-colors cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-48 p-1" align="end">
                        <button
                          type="button"
                          onClick={() => openManageModal(vehicle)}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#2c3242] rounded-md flex items-center gap-2 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#c1552c]" />
                          <span>Edit / Odometer / Compliance</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLogServiceDone(vehicle)}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-md flex items-center gap-2 cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>Mark Service Completed</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickStatusChange(
                              vehicle,
                              vehicle.status === "Maintenance" ? "Available" : "Maintenance"
                            )
                          }
                          className="w-full text-left px-3 py-2 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-md flex items-center gap-2 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {vehicle.status === "Maintenance"
                              ? "Set Available"
                              : "Put in Maintenance"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCar(vehicle)}
                          className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-md flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Vehicle</span>
                        </button>
                      </PopoverContent>
                    </Popover>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {/* Pagination Footer */}
        <div className="bg-gray-50 dark:bg-[#171a22] px-6 py-3.5 border-t border-gray-200 dark:border-[#2c3242] flex items-center justify-between">
          <span className="text-xs font-medium text-gray-500 dark:text-[#8a8d96]">
            Page{" "}
            <span className="text-gray-900 dark:text-[#f2e9de]">
              {vehicles.pagination.currentPage || 1}
            </span>{" "}
            of{" "}
            <span className="text-gray-900 dark:text-[#f2e9de]">
              {vehicles.pagination.totalPages || 1}
            </span>{" "}
            (Total: {vehicles.pagination.totalCars || 0})
          </span>
          <div className="flex space-x-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-1.5 border border-gray-300 dark:border-[#3a3d45] rounded-lg text-xs font-semibold text-gray-600 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#2c3242] transition-colors disabled:opacity-50 cursor-pointer"
              disabled={!vehicles.pagination.hasPreviousPage}
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="px-3.5 py-1.5 border border-gray-300 dark:border-[#3a3d45] rounded-lg text-xs font-semibold text-gray-600 dark:text-[#cfd3da] hover:bg-gray-100 dark:hover:bg-[#2c3242] transition-colors disabled:opacity-50 cursor-pointer"
              disabled={!vehicles.pagination.hasNextPage}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Manage / Edit / Service Vehicle Modal */}
      <Dialog open={Boolean(manageTarget)} onOpenChange={(open) => !open && setManageTarget(null)}>
        <DialogContent className="sm:max-w-lg rounded-2xl bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Car className="w-5 h-5 text-[#c1552c]" />
              <span>Manage Vehicle — {manageTarget?.name}</span>
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveManage} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  Vehicle Model
                </label>
                <input
                  required
                  type="text"
                  value={manageForm.name}
                  onChange={(e) => setManageForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  Plate Number
                </label>
                <input
                  required
                  type="text"
                  value={manageForm.car_Number}
                  onChange={(e) => setManageForm((p) => ({ ...p, car_Number: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-3 py-2 text-xs uppercase font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  Transmission
                </label>
                <select
                  value={manageForm.transmission}
                  onChange={(e) => setManageForm((p) => ({ ...p, transmission: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-2 text-xs"
                >
                  <option value="Manual">Manual</option>
                  <option value="Automatic">Automatic</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  Odometer (km)
                </label>
                <input
                  type="number"
                  min="0"
                  value={manageForm.odometerKm}
                  onChange={(e) => setManageForm((p) => ({ ...p, odometerKm: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  Status
                </label>
                <select
                  value={manageForm.statusOverride}
                  onChange={(e) => setManageForm((p) => ({ ...p, statusOverride: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-2 text-xs"
                >
                  <option value="Available">Available</option>
                  <option value="On Lesson">On Lesson</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  Insurance Expiry
                </label>
                <input
                  type="date"
                  value={manageForm.insuranceExpiry}
                  onChange={(e) => setManageForm((p) => ({ ...p, insuranceExpiry: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600 dark:text-[#a1a7b5] block mb-1">
                  PUC Expiry
                </label>
                <input
                  type="date"
                  value={manageForm.pucExpiry}
                  onChange={(e) => setManageForm((p) => ({ ...p, pucExpiry: e.target.value }))}
                  className="w-full rounded-lg border border-gray-200 dark:border-[#323848] bg-gray-50 dark:bg-[#171a22] px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            {/* Quick Service Done Box */}
            <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 space-y-2">
              <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5" />
                <span>Log Service Completed Today (Optional Expense Entry)</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  placeholder="Service Bill ₹ (Optional)"
                  value={serviceCost}
                  onChange={(e) => setServiceCost(e.target.value)}
                  className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-[#171a22] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="Service notes (e.g. Oil + Brakes)"
                  value={serviceNote}
                  onChange={(e) => setServiceNote(e.target.value)}
                  className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-[#171a22] px-2.5 py-1.5 text-xs"
                />
              </div>
              <button
                type="button"
                disabled={savingManage}
                onClick={() => handleLogServiceDone(manageTarget, serviceCost, serviceNote)}
                className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Mark Service Done &amp; Set Available
              </button>
            </div>

            <DialogFooter className="pt-2">
              <button
                type="button"
                onClick={() => setManageTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-200 dark:border-[#323848] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingManage}
                className="px-5 py-2 rounded-lg bg-[#c1552c] hover:bg-[#a64724] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {savingManage ? "Saving..." : "Save Vehicle Details"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={alertInfo.open}
        onOpenChange={(open) => setAlertInfo((prev) => ({ ...prev, open }))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{alertInfo.title}</AlertDialogTitle>
            <AlertDialogDescription>{alertInfo.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setAlertInfo((prev) => ({ ...prev, open: false }))}>
              OK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
