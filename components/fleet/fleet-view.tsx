"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck,
  AlertTriangle,
  Wrench,
  ShieldCheck,
  Plus,
  X,
  Scale,
  Package,
  Search,
  Edit3,
  Trash2,
  Download,
  MapPin,
  User,
  Phone,
  Calendar,
  ArrowRight,
  Layers,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { formatCurrency, formatDate, formatWeight } from "@/lib/utils";
import {
  createVehicleAction,
  updateVehicleAction,
  updateVehicleComplianceAction,
  deleteVehicleAction,
} from "@/server/actions/fleet";
import type { Vehicle, Asset } from "@/server/db/schema";

type VehicleType =
  | "tuk_tuk_cargo"
  | "motorbike"
  | "pickup_utility"
  | "handcart_crew"
  | "flatbed_truck"
  | "compactor_truck"
  | "skip_loader";

type VehicleStatus =
  | "active"
  | "in_transit"
  | "maintenance"
  | "idle"
  | "decommissioned";

const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  tuk_tuk_cargo: "Cargo Tuk-Tuk",
  motorbike: "Motorbike",
  pickup_utility: "Pickup Utility",
  handcart_crew: "Handcart Crew",
  flatbed_truck: "Flatbed Truck",
  compactor_truck: "Compactor Truck",
  skip_loader: "Skip Loader",
};

function isExpiringSoonOrExpired(dateStr: string | null): "expired" | "soon" | "ok" {
  if (!dateStr) return "ok";
  const today = new Date();
  const target = new Date(dateStr);
  const diffDays = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "expired";
  if (diffDays <= 30) return "soon";
  return "ok";
}

interface FleetViewProps {
  initialVehicles: Vehicle[];
  initialAssets: Asset[];
}

export function FleetView({ initialVehicles, initialAssets }: FleetViewProps) {
  const router = useRouter();
  const [vehiclesList, setVehiclesList] = useState<Vehicle[]>(initialVehicles);
  const [activeTab, setActiveTab] = useState<"vehicles" | "assets">("vehicles");

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // Add / Edit Vehicle Modal
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formLoading, setFormLoading] = useState(false);

  const [plateNumber, setPlateNumber] = useState("");
  const [model, setModel] = useState("");
  const [vType, setVType] = useState<VehicleType>("tuk_tuk_cargo");
  const [capacityKg, setCapacityKg] = useState("500");
  const [driverName, setDriverName] = useState("");
  const [driverPhone, setDriverPhone] = useState("");
  const [vStatus, setVStatus] = useState<VehicleStatus>("active");
  const [insuranceExpiry, setInsuranceExpiry] = useState("");
  const [inspectionExpiry, setInspectionExpiry] = useState("");
  const [depotLocation, setDepotLocation] = useState("Central Transfer Station");

  // Maintenance / Status Quick Modal
  const [selectedForMaint, setSelectedForMaint] = useState<Vehicle | null>(null);
  const [maintStatus, setMaintStatus] = useState<VehicleStatus>("active");
  const [maintInsurance, setMaintInsurance] = useState("");
  const [maintInspection, setMaintInspection] = useState("");
  const [maintLoading, setMaintLoading] = useState(false);

  // Live KPIs
  const operatingCount = useMemo(
    () => vehiclesList.filter((v) => v.status === "active" || v.status === "in_transit").length,
    [vehiclesList]
  );

  const maintenanceCount = useMemo(
    () => vehiclesList.filter((v) => v.status === "maintenance").length,
    [vehiclesList]
  );

  const complianceAlertCount = useMemo(
    () =>
      vehiclesList.filter(
        (v) =>
          isExpiringSoonOrExpired(v.insuranceExpiryDate) !== "ok" ||
          isExpiringSoonOrExpired(v.inspectionExpiryDate) !== "ok"
      ).length,
    [vehiclesList]
  );

  const goodAssetsCount = useMemo(
    () =>
      initialAssets.filter(
        (a) => a.condition === "Excellent" || a.condition === "Good"
      ).length,
    [initialAssets]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: vehiclesList.length,
      active: 0,
      in_transit: 0,
      maintenance: 0,
      idle: 0,
      decommissioned: 0,
    };
    vehiclesList.forEach((v) => {
      counts[v.status] = (counts[v.status] || 0) + 1;
    });
    return counts;
  }, [vehiclesList]);

  const filteredVehicles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vehiclesList.filter((v) => {
      const matchesStatus = statusFilter === "all" || v.status === statusFilter;
      const matchesType = typeFilter === "all" || v.type === typeFilter;
      const matchesSearch =
        !q ||
        v.plateNumber.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        (v.assignedDriverName || "").toLowerCase().includes(q) ||
        (v.depotLocation || "").toLowerCase().includes(q);
      return matchesStatus && matchesType && matchesSearch;
    });
  }, [vehiclesList, searchTerm, statusFilter, typeFilter]);

  const openAddVehicleModal = () => {
    setEditingVehicle(null);
    setFormError(null);
    setPlateNumber("");
    setModel("");
    setVType("tuk_tuk_cargo");
    setCapacityKg("500");
    setDriverName("");
    setDriverPhone("");
    setVStatus("active");
    setInsuranceExpiry("");
    setInspectionExpiry("");
    setDepotLocation("Central Transfer Station");
    setIsVehicleModalOpen(true);
  };

  const openEditVehicleModal = (v: Vehicle) => {
    setEditingVehicle(v);
    setFormError(null);
    setPlateNumber(v.plateNumber);
    setModel(v.model);
    setVType(v.type as VehicleType);
    setCapacityKg(v.capacityKg);
    setDriverName(v.assignedDriverName || "");
    setDriverPhone(v.assignedDriverPhone || "");
    setVStatus(v.status as VehicleStatus);
    setInsuranceExpiry(v.insuranceExpiryDate || "");
    setInspectionExpiry(v.inspectionExpiryDate || "");
    setDepotLocation(v.depotLocation || "Central Transfer Station");
    setIsVehicleModalOpen(true);
  };

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormLoading(true);

    try {
      const payload = {
        plateNumber,
        model,
        type: vType,
        capacityKg: parseFloat(capacityKg) || 0,
        assignedDriverName: driverName,
        assignedDriverPhone: driverPhone,
        status: vStatus,
        insuranceExpiryDate: insuranceExpiry || undefined,
        inspectionExpiryDate: inspectionExpiry || undefined,
        depotLocation,
      };

      const res = editingVehicle
        ? await updateVehicleAction({ ...payload, vehicleId: editingVehicle.id })
        : await createVehicleAction(payload);

      if (res.success && res.data) {
        const saved = res.data as Vehicle;
        setVehiclesList((prev) =>
          editingVehicle
            ? prev.map((v) => (v.id === saved.id ? saved : v))
            : [saved, ...prev]
        );
        setIsVehicleModalOpen(false);
        router.refresh();
      } else {
        setFormError(res.error || "Failed to save vehicle.");
      }
    } catch {
      setFormError("Unexpected error saving vehicle.");
    } finally {
      setFormLoading(false);
    }
  };

  const handleSaveMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedForMaint) return;
    setMaintLoading(true);

    try {
      const res = await updateVehicleComplianceAction({
        vehicleId: selectedForMaint.id,
        status: maintStatus,
        insuranceExpiryDate: maintInsurance || undefined,
        inspectionExpiryDate: maintInspection || undefined,
      });

      if (res.success && res.data) {
        const saved = res.data as Vehicle;
        setVehiclesList((prev) => prev.map((v) => (v.id === saved.id ? saved : v)));
        setSelectedForMaint(null);
        router.refresh();
      } else {
        alert(res.error || "Failed to update vehicle status.");
      }
    } finally {
      setMaintLoading(false);
    }
  };

  const handleArchiveVehicle = async (v: Vehicle) => {
    if (!window.confirm(`Archive vehicle ${v.plateNumber} (${v.model})?`)) return;
    const res = await deleteVehicleAction({ vehicleId: v.id });
    if (res.success) {
      setVehiclesList((prev) => prev.filter((item) => item.id !== v.id));
      router.refresh();
    } else {
      alert(res.error || "Failed to archive vehicle.");
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Plate / Tag",
      "Model",
      "Type",
      "Status",
      "Capacity (kg)",
      "Assigned Driver",
      "Driver Phone",
      "Depot",
      "Insurance Expiry",
      "Inspection Expiry",
    ];
    const rows = filteredVehicles.map((v) => [
      v.plateNumber,
      `"${v.model.replace(/"/g, '""')}"`,
      VEHICLE_TYPE_LABELS[v.type as VehicleType] || v.type,
      v.status,
      v.capacityKg,
      `"${(v.assignedDriverName || "").replace(/"/g, '""')}"`,
      `"${(v.assignedDriverPhone || "").replace(/"/g, '""')}"`,
      `"${(v.depotLocation || "").replace(/"/g, '""')}"`,
      v.insuranceExpiryDate || "",
      v.inspectionExpiryDate || "",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rafiki-fleet-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E3E9E5]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Vehicle &amp; Asset Management
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Manage tuk-tuks, motorbikes, pickups, trucks, driver assignments, compliance renewals, and depot assets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredVehicles.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-nested bg-white border border-[#E3E9E5] text-xs font-semibold text-slate-700 hover:bg-[#F0F4F2] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00993F]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={openAddVehicleModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold shadow-sm hover:bg-[#008235] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Register Vehicle</span>
          </button>
        </div>
      </div>

      {/* Live Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Active Fleet"
          value={`${operatingCount} / ${vehiclesList.length}`}
          subtitle="Tuk-tuks, motorbikes & trucks active"
          icon={<Truck className="w-5 h-5" />}
          accentColor="primary"
        />

        <StatCard
          title="In Maintenance"
          value={`${maintenanceCount}`}
          subtitle={
            maintenanceCount > 0
              ? "Currently under repair or servicing"
              : "All vehicles operational"
          }
          icon={<Wrench className="w-5 h-5" />}
          accentColor={maintenanceCount > 0 ? "amber" : "cyan"}
        />

        <StatCard
          title="Compliance Alerts"
          value={`${complianceAlertCount}`}
          subtitle={
            complianceAlertCount > 0
              ? "Insurance / inspection due within 30d"
              : "All renewals up to date"
          }
          icon={<AlertTriangle className="w-5 h-5" />}
          accentColor={complianceAlertCount > 0 ? "amber" : "primary"}
        />

        <StatCard
          title="Registered Assets"
          value={`${initialAssets.length}`}
          subtitle={`${goodAssetsCount} in Good / Excellent condition`}
          icon={<Package className="w-5 h-5" />}
          accentColor="neutral"
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E9E5] pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("vehicles")}
            className={`flex items-center gap-2 px-4 py-2 rounded-nested text-xs font-bold transition-all cursor-pointer ${
              activeTab === "vehicles"
                ? "bg-[#00993F] text-white shadow-sm"
                : "text-[#4B5563] hover:bg-[#F0F4F2]"
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Fleet Registry ({vehiclesList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("assets")}
            className={`flex items-center gap-2 px-4 py-2 rounded-nested text-xs font-bold transition-all cursor-pointer ${
              activeTab === "assets"
                ? "bg-[#00993F] text-white shadow-sm"
                : "text-[#4B5563] hover:bg-[#F0F4F2]"
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>Physical Assets ({initialAssets.length})</span>
          </button>
        </div>

        <Link
          href="/fleet/maintenance"
          className="inline-flex items-center gap-1 text-xs font-bold text-[#00993F] hover:underline"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Maintenance &amp; Compliance</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Vehicles Tab */}
      {activeTab === "vehicles" && (
        <div className="space-y-4">
          {/* Status Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: "all", label: "All Vehicles" },
              { id: "active", label: "Active" },
              { id: "in_transit", label: "In Transit" },
              { id: "maintenance", label: "Maintenance" },
              { id: "idle", label: "Idle" },
              { id: "decommissioned", label: "Decommissioned" },
            ].map((pill) => {
              const isSelected = statusFilter === pill.id;
              const count = statusCounts[pill.id] || 0;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#00993F] text-white shadow-sm"
                      : "bg-white text-[#4B5563] border border-[#E3E9E5] hover:bg-[#F0F4F2]"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{pill.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      isSelected ? "bg-white/20 text-white" : "bg-[#F0F4F2] text-slate-700"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Type Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search plate, model, driver, or depot..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <select
                aria-label="Filter by vehicle type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-slate-700 font-medium focus:outline-none focus:border-[#00993F]"
              >
                <option value="all">All Vehicle Types</option>
                {Object.entries(VEHICLE_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-xs font-medium text-[#4B5563]">
              Showing <strong>{filteredVehicles.length}</strong> of {vehiclesList.length} vehicles
            </div>
          </div>

          {/* Vehicles Grid */}
          {filteredVehicles.length === 0 ? (
            <div className="p-10 rounded-card bg-white border border-[#E3E9E5] text-center text-xs text-[#9CA3AF]">
              {vehiclesList.length === 0
                ? "No vehicles registered yet. Click 'Register Vehicle' to add a tuk-tuk, motorbike, or truck."
                : "No vehicles match your current filters."}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredVehicles.map((v) => {
                const insState = isExpiringSoonOrExpired(v.insuranceExpiryDate);
                const inspState = isExpiringSoonOrExpired(v.inspectionExpiryDate);
                const hasComplianceAlert = insState !== "ok" || inspState !== "ok";

                return (
                  <div
                    key={v.id}
                    className={`bg-white rounded-card p-5 border shadow-card-elevated transition-all ${
                      insState === "expired" || inspState === "expired"
                        ? "border-red-300 ring-1 ring-red-200"
                        : hasComplianceAlert || v.status === "maintenance"
                        ? "border-[#FCE38A] ring-1 ring-[#FECA36]"
                        : "border-[#E3E9E5]"
                    }`}
                  >
                    {/* Top Bar */}
                    <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F0F4F2]">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-extrabold text-slate-900">
                            {v.plateNumber}
                          </span>
                          <Badge
                            variant={
                              v.status === "active"
                                ? "primary"
                                : v.status === "in_transit"
                                ? "cyan"
                                : v.status === "maintenance"
                                ? "amber"
                                : "neutral"
                            }
                            dot
                          >
                            {v.status.replace("_", " ")}
                          </Badge>
                        </div>
                        <p className="text-xs font-semibold text-[#4B5563] mt-0.5">
                          {v.model} • {VEHICLE_TYPE_LABELS[v.type as VehicleType] || v.type}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditVehicleModal(v)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#00993F] hover:bg-[#EDF9F1] transition-colors cursor-pointer"
                          title="Edit vehicle"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveVehicle(v)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Archive vehicle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Compliance Alert Banner */}
                    {hasComplianceAlert && (
                      <div
                        className={`mt-3 px-3 py-2 rounded-nested text-[11px] font-bold flex items-center gap-2 ${
                          insState === "expired" || inspState === "expired"
                            ? "bg-red-50 border border-red-200 text-red-700"
                            : "bg-[#FFF8D6] border border-[#FCE38A] text-[#785608]"
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {insState === "expired" || inspState === "expired"
                            ? "Insurance or statutory inspection has expired."
                            : "Insurance or statutory inspection renewal due within 30 days."}
                        </span>
                      </div>
                    )}

                    {/* Vehicle Details Grid */}
                    <div className="grid grid-cols-2 gap-2.5 mt-4 text-xs">
                      <div className="p-2.5 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                        <span className="text-[10px] text-[#6B7280] flex items-center gap-1">
                          <Scale className="w-3 h-3" /> Load Capacity
                        </span>
                        <span className="font-mono font-bold text-slate-900 mt-0.5 block">
                          {formatWeight(v.capacityKg, "auto")}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                        <span className="text-[10px] text-[#6B7280] flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> Depot Base
                        </span>
                        <span className="font-semibold text-slate-900 mt-0.5 block truncate">
                          {v.depotLocation || "Central Depot"}
                        </span>
                      </div>
                    </div>

                    {/* Driver & Compliance Dates */}
                    <div className="mt-3.5 pt-3 border-t border-[#F0F4F2] grid grid-cols-2 gap-2 text-[11px] text-[#4B5563]">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#00993F] shrink-0" />
                        <span className="truncate font-semibold text-slate-800">
                          {v.assignedDriverName || "Unassigned"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#08A6BA] shrink-0" />
                        <span className="truncate">{v.assignedDriverPhone || "—"}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>
                          Insurance:{" "}
                          {v.insuranceExpiryDate ? formatDate(v.insuranceExpiryDate) : "—"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>
                          Inspection:{" "}
                          {v.inspectionExpiryDate ? formatDate(v.inspectionExpiryDate) : "—"}
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="mt-4 pt-3 border-t border-[#F0F4F2] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditVehicleModal(v)}
                        className="flex-1 py-2 px-3 rounded-nested bg-[#F6F8F7] hover:bg-[#EDF9F1] border border-[#E3E9E5] text-xs font-bold text-slate-800 hover:text-[#00682B] transition-colors cursor-pointer"
                      >
                        Edit Details
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedForMaint(v);
                          setMaintStatus(v.status as VehicleStatus);
                          setMaintInsurance(v.insuranceExpiryDate || "");
                          setMaintInspection(v.inspectionExpiryDate || "");
                        }}
                        className="flex-1 py-2 px-3 rounded-nested bg-[#EDF9F1] hover:bg-[#D3F3DE] border border-[#ADE4C1] text-xs font-bold text-[#00682B] transition-colors cursor-pointer"
                      >
                        Status &amp; Renewals
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Assets Tab */}
      {activeTab === "assets" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#4B5563]">
              Live snapshot of tracked containers, scales, and physical depot equipment.
            </p>
            <Link
              href="/fleet/assets"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold hover:bg-[#008235] transition-colors"
            >
              <span>Manage Containers &amp; Assets</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="bg-white rounded-card border border-[#E3E9E5] shadow-card-elevated overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#E3E9E5]">
                  <tr className="text-[#4B5563] font-semibold">
                    <th className="py-3 px-4">Asset Tag</th>
                    <th className="py-3 px-4">Equipment Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Condition</th>
                    <th className="py-3 px-4 text-right">Purchase Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F4F2]">
                  {initialAssets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#9CA3AF]">
                        No physical assets registered yet. Open &quot;Manage Containers &amp; Assets&quot; to add equipment.
                      </td>
                    </tr>
                  ) : (
                    initialAssets.map((a) => (
                      <tr key={a.id} className="hover:bg-[#F6F8F7] transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                          {a.assetTag}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{a.name}</td>
                        <td className="py-3.5 px-4 capitalize text-[#4B5563]">
                          {a.category.replace(/_/g, " ")}
                        </td>
                        <td className="py-3.5 px-4 text-[#4B5563]">{a.location}</td>
                        <td className="py-3.5 px-4">
                          <Badge
                            variant={
                              a.condition === "Excellent" || a.condition === "Good"
                                ? "primary"
                                : a.condition === "Fair"
                                ? "amber"
                                : "danger"
                            }
                            dot
                          >
                            {a.condition || "Good"}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                          {a.purchaseCost ? formatCurrency(a.purchaseCost, "KES") : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Register / Edit Vehicle Modal */}
      {isVehicleModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsVehicleModalOpen(false)}
        >
          <div
            className="bg-white rounded-card max-w-xl w-full p-6 shadow-modal border border-[#E3E9E5] my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F4F2]">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#00993F]" />
                {editingVehicle
                  ? `Edit Vehicle — ${editingVehicle.plateNumber}`
                  : "Register Fleet Vehicle"}
              </h3>
              <button
                type="button"
                onClick={() => setIsVehicleModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 p-2.5 rounded-nested bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveVehicle} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Plate / Registration Tag *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="KTWA 482B / KMGA 102C"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono uppercase focus:outline-none focus:border-[#00993F]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Vehicle Model *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Bajaj Maxima Cargo / Boxer 150"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Vehicle Type *</label>
                  <select
                    value={vType}
                    onChange={(e) => setVType(e.target.value as VehicleType)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                  >
                    {Object.entries(VEHICLE_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Status *</label>
                  <select
                    value={vStatus}
                    onChange={(e) => setVStatus(e.target.value as VehicleStatus)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                  >
                    <option value="active">Active</option>
                    <option value="in_transit">In Transit</option>
                    <option value="maintenance">Maintenance</option>
                    <option value="idle">Idle</option>
                    <option value="decommissioned">Decommissioned</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Load Capacity (kg) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={capacityKg}
                    onChange={(e) => setCapacityKg(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Assigned Driver / Rider
                  </label>
                  <input
                    type="text"
                    placeholder="Driver or rider full name"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+254 7XX XXX XXX"
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Depot Location</label>
                  <input
                    type="text"
                    value={depotLocation}
                    onChange={(e) => setDepotLocation(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Insurance Expiry</label>
                  <input
                    type="date"
                    value={insuranceExpiry}
                    onChange={(e) => setInsuranceExpiry(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Inspection Expiry</label>
                  <input
                    type="date"
                    value={inspectionExpiry}
                    onChange={(e) => setInspectionExpiry(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setIsVehicleModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {formLoading
                    ? "Saving..."
                    : editingVehicle
                    ? "Save Changes"
                    : "Register Vehicle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status & Renewals Modal */}
      {selectedForMaint && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedForMaint(null)}
        >
          <div
            className="bg-white rounded-card max-w-md w-full p-6 shadow-modal border border-[#E3E9E5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F4F2]">
              <h3 className="text-sm font-extrabold text-slate-900">
                Status &amp; Renewals — {selectedForMaint.plateNumber}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedForMaint(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMaintenance} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-[#4B5563] block mb-1">Operational Status *</label>
                <select
                  value={maintStatus}
                  onChange={(e) => setMaintStatus(e.target.value as VehicleStatus)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                >
                  <option value="active">Active (Ready for Dispatch)</option>
                  <option value="in_transit">In Transit</option>
                  <option value="maintenance">In Maintenance / Repair</option>
                  <option value="idle">Idle</option>
                  <option value="decommissioned">Decommissioned</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Insurance Expiry Date
                </label>
                <input
                  type="date"
                  value={maintInsurance}
                  onChange={(e) => setMaintInsurance(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Statutory Inspection Expiry Date
                </label>
                <input
                  type="date"
                  value={maintInspection}
                  onChange={(e) => setMaintInspection(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setSelectedForMaint(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={maintLoading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {maintLoading ? "Saving..." : "Update Status & Dates"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
